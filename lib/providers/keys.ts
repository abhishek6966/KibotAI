import { PROVIDERS, OPENROUTER_KEY_URL, PERPLEXITY_PROBE_URL, REPLICATE_ACCOUNT_URL, authHeaders } from "@/lib/providers/catalog";
import { unpackCredential, type StoredCredential } from "@/lib/providers/credential";
import { ambiguousChoices, detectPrefix, looksLikeSkKey } from "@/lib/providers/detect";
import { parseModelList } from "@/lib/providers/parse";
import { signAws } from "@/lib/providers/sigv4";
import { ProviderError, type FetchLike, type ProviderId, type RawModel } from "@/lib/providers/types";

const PROBE_TIMEOUT = 6_000;

export class ChooseProviderError extends ProviderError {
  providers: { id: ProviderId; label: string; keyPage: string }[];

  constructor(providers: { id: ProviderId; label: string; keyPage: string }[]) {
    super("Choose which provider this key belongs to.", 409, "unknown", false);
    this.name = "ChooseProviderError";
    this.providers = providers;
  }
}

export type KeyCard = { title: string; detail: string; fix: string; href: string; provider: string };

export function keyErrorCard(provider: string, status: number): KeyCard {
  const spec = PROVIDERS[provider as ProviderId];
  const label = spec?.label ?? "That provider";
  const detail =
    status === 401 || status === 403
      ? "The key was rejected."
      : status === 404
        ? "The model list for this key was not found."
        : status === 429
          ? "The provider asked KibotAI to slow down."
          : status === 0
            ? "KibotAI could not reach the provider."
            : "The provider did not accept the key.";
  return {
    title: `${label} did not accept this key`,
    detail,
    fix: spec?.keyPage ? "Create a new key on the provider’s site and paste the whole value." : "Check the value, then try again.",
    href: spec?.keyPage || "",
    provider,
  };
}

async function request(fetchImpl: FetchLike, url: string, init: RequestInit, provider: string, timeout = PROBE_TIMEOUT) {
  try {
    return await fetchImpl(url, { ...init, signal: init.signal ?? AbortSignal.timeout(timeout) });
  } catch {
    throw new ProviderError(keyErrorCard(provider, 0).title, 0, provider, true);
  }
}

function headers(provider: ProviderId, key: string) {
  return { Accept: "application/json", ...authHeaders(PROVIDERS[provider], key) };
}

function googleAttempts(key: string) {
  const listed = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100";
  return [
    { url: listed, headers: { "x-goog-api-key": key } },
    { url: listed, headers: { Authorization: `Bearer ${key}` } },
    { url: `${listed}&key=${encodeURIComponent(key)}`, headers: {} as Record<string, string> },
    { url: "https://aiplatform.googleapis.com/v1/publishers/google/models", headers: { Authorization: `Bearer ${key}` } },
  ];
}

async function listGoogle(key: string, fetchImpl: FetchLike) {
  const failures: ProviderError[] = [];
  const attempts = googleAttempts(key).map(async (attempt) => {
    const response = await request(fetchImpl, attempt.url, { headers: { Accept: "application/json", ...attempt.headers } }, "google");
    if (!response.ok) throw await errorFrom(response, "google");
    const models = parseModelList(await response.json().catch(() => ({})));
    if (!models.length) throw new ProviderError(keyErrorCard("google", 404).title, 404, "google", false);
    return models;
  });
  try {
    return await Promise.any(attempts);
  } catch (error) {
    if (error instanceof AggregateError) {
      for (const item of error.errors) if (item instanceof ProviderError) failures.push(item);
    }
    throw failures[0] ?? new ProviderError(keyErrorCard("google", 401).title, 401, "google", false);
  }
}

export async function vertexAccessToken(key: string, fetchImpl: FetchLike) {
  const account = JSON.parse(key) as { client_email?: string; private_key?: string; project_id?: string; token_uri?: string };
  if (!account.client_email || !account.private_key) throw new ProviderError(keyErrorCard("vertex", 400).title, 400, "vertex", false);
  const { createSign } = await import("node:crypto");
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claim = Buffer.from(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      aud: account.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  ).toString("base64url");
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const assertion = `${header}.${claim}.${signer.sign(account.private_key).toString("base64url")}`;
  const response = await request(
    fetchImpl,
    account.token_uri || "https://oauth2.googleapis.com/token",
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${assertion}` },
    "vertex",
  );
  if (!response.ok) throw await errorFrom(response, "vertex");
  const json = (await response.json()) as { access_token?: string };
  if (!json.access_token) throw new ProviderError(keyErrorCard("vertex", 401).title, 401, "vertex", false);
  return { token: json.access_token, project: account.project_id || "" };
}

async function listVertex(key: string, fetchImpl: FetchLike) {
  const { token, project } = await vertexAccessToken(key, fetchImpl);
  const url = project
    ? `https://us-central1-aiplatform.googleapis.com/v1/projects/${project}/locations/us-central1/publishers/google/models`
    : "https://aiplatform.googleapis.com/v1/publishers/google/models";
  const response = await request(fetchImpl, url, { headers: { Authorization: `Bearer ${token}` } }, "vertex");
  if (!response.ok) throw await errorFrom(response, "vertex");
  const payload = (await response.json().catch(() => ({}))) as { publisherModels?: { name?: string; displayName?: string }[] };
  const models = parseModelList(payload);
  if (models.length) return models;
  return (payload.publisherModels ?? []).flatMap((item) => {
    const name = item.name?.split("/").pop();
    return name ? [{ id: name, name: item.displayName || name }] : [];
  });
}

async function listBedrock(cred: StoredCredential, fetchImpl: FetchLike) {
  const region = cred.region || "us-east-1";
  if (!cred.secret) throw new ProviderError("AWS Bedrock needs the secret access key and a region.", 400, "bedrock", false);
  const url = `https://bedrock.${region}.amazonaws.com/foundation-models`;
  const signed = signAws({ method: "GET", url, region, service: "bedrock", accessKeyId: cred.key, secretAccessKey: cred.secret });
  const response = await request(fetchImpl, url, { headers: signed }, "bedrock");
  if (!response.ok) throw await errorFrom(response, "bedrock");
  const payload = (await response.json().catch(() => ({}))) as { modelSummaries?: { modelId?: string; modelName?: string }[] };
  const models = (payload.modelSummaries ?? []).flatMap((item) => (item.modelId ? [{ id: item.modelId, name: item.modelName || item.modelId }] : []));
  if (!models.length) throw new ProviderError(keyErrorCard("bedrock", 404).title, 404, "bedrock", false);
  return models;
}

async function listAzure(cred: StoredCredential, fetchImpl: FetchLike) {
  const endpoint = (cred.baseUrl || "").replace(/\/$/, "");
  if (!endpoint.startsWith("https://")) throw new ProviderError("Azure OpenAI needs an https endpoint and a key.", 400, "azure", false);
  const response = await request(
    fetchImpl,
    `${endpoint}/openai/models?api-version=2024-10-21`,
    { headers: { "api-key": cred.key, Accept: "application/json" } },
    "azure",
  );
  if (!response.ok) throw await errorFrom(response, "azure");
  const models = parseModelList(await response.json().catch(() => ({})));
  if (!models.length) throw new ProviderError(keyErrorCard("azure", 404).title, 404, "azure", false);
  return models;
}

export async function listModels(provider: ProviderId, rawKey: string, fetchImpl: FetchLike = fetch, extra: Partial<StoredCredential> = {}): Promise<RawModel[]> {
  const cred = { ...unpackCredential(rawKey), ...extra, key: extra.key || unpackCredential(rawKey).key };
  const key = cred.key;
  if (provider === "google") return listGoogle(key, fetchImpl);
  if (provider === "vertex") return listVertex(key, fetchImpl);
  if (provider === "bedrock") return listBedrock(cred, fetchImpl);
  if (provider === "azure") return listAzure(cred, fetchImpl);

  const spec = PROVIDERS[provider];
  if (provider === "ollama" || provider === "custom") {
    const base = (cred.baseUrl || spec.base || "").replace(/\/$/, "");
    if (!base) throw new ProviderError("Add the base URL for this endpoint.", 400, provider, false);
    const response = await request(fetchImpl, `${base}/models`, { headers: headers(provider, key) }, provider);
    if (!response.ok) throw await errorFrom(response, provider);
    return parseModelList(await response.json().catch(() => ({})));
  }
  if (provider === "openrouter") {
    const auth = await request(fetchImpl, OPENROUTER_KEY_URL, { headers: headers(provider, key) }, provider);
    if (!auth.ok) throw await errorFrom(auth, provider);
  }
  if (provider === "replicate") {
    const account = await request(fetchImpl, REPLICATE_ACCOUNT_URL, { headers: headers(provider, key) }, provider);
    if (!account.ok) throw await errorFrom(account, provider);
  }
  if (provider === "perplexity") {
    const probe = await request(
      fetchImpl,
      PERPLEXITY_PROBE_URL,
      { method: "POST", headers: { ...headers(provider, key), "Content-Type": "application/json" }, body: JSON.stringify({ model: "sonar", messages: [{ role: "user", content: "ok" }], max_tokens: 1 }) },
      provider,
    );
    if (probe.status === 401 || probe.status === 403) throw await errorFrom(probe, provider);
  }

  const response = await request(fetchImpl, spec.modelsUrl(key), { headers: headers(provider, key) }, provider);
  if (!response.ok) {
    if (spec.fallbackModels?.length && response.status !== 401 && response.status !== 403) return spec.fallbackModels;
    if (provider === "perplexity" && (response.status === 404 || response.status === 405)) return [{ id: "sonar", name: "sonar" }];
    throw await errorFrom(response, provider);
  }
  const payload = await response.json().catch(() => ({}));
  const models = parseModelList(payload);
  if (models.length) return mergeFallbackModels(models, spec.fallbackModels);
  if (spec.fallbackModels?.length) return spec.fallbackModels;
  if (provider === "perplexity") return [{ id: "sonar", name: "sonar" }];
  return models;
}

function mergeFallbackModels(models: RawModel[], extra?: RawModel[]) {
  if (!extra?.length) return models;
  const seen = new Set(models.map((model) => model.id));
  return [...models, ...extra.filter((model) => !seen.has(model.id))];
}

const LIKELY_SK: ProviderId[] = ["openai", "stability", "deepseek", "together", "mistral", "groq"];

export async function resolveKey(
  raw: string,
  fetchImpl: FetchLike = fetch,
  options: { provider?: ProviderId; baseUrl?: string; region?: string; secret?: string; probeLikely?: boolean } = {},
): Promise<{ provider: ProviderId; models: RawModel[] }> {
  const key = raw.trim();
  const guess = detectPrefix(key);
  if (key.length < 8 && guess !== "ollama") throw new ProviderError("That key is too short to be valid.", 400, "unknown", false);
  if (guess === "ambiguous" && !options.provider) {
    if (options.probeLikely && looksLikeSkKey(key)) {
      const found = await probeParallel(LIKELY_SK, key, fetchImpl, options);
      if (found) return found;
    }
    throw new ChooseProviderError(ambiguousChoices(key));
  }
  const provider = (options.provider ?? guess) as ProviderId;
  if (!PROVIDERS[provider]) throw new ChooseProviderError(ambiguousChoices(key));
  const models = await listModels(provider, key, fetchImpl, options);
  return { provider, models };
}

async function probeParallel(candidates: ProviderId[], key: string, fetchImpl: FetchLike, options: { baseUrl?: string; region?: string; secret?: string }) {
  try {
    return await Promise.any(
      candidates.map(async (provider) => {
        const models = await listModels(provider, key, fetchImpl, options);
        if (!models.length) throw new Error("empty");
        return { provider, models };
      }),
    );
  } catch {
    return null;
  }
}

async function errorFrom(response: Response, provider: string) {
  await response.text().catch(() => "");
  const retryable = response.status === 408 || response.status === 409 || response.status === 429 || response.status >= 500;
  const card = keyErrorCard(provider, response.status);
  return new ProviderError(card.title, response.status, provider, retryable);
}
