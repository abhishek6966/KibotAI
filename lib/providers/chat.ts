import { authHeaders, PROVIDERS } from "@/lib/providers/catalog";
import { unpackCredential } from "@/lib/providers/credential";
import { vertexAccessToken } from "@/lib/providers/keys";
import { signAws } from "@/lib/providers/sigv4";
import {
  anthropicCompleteText,
  anthropicDelta,
  geminiText,
  openAiDelta,
  readSseEvents,
} from "@/lib/providers/parse";
import {
  ProviderError,
  type ChatMessage,
  type FetchLike,
  type ProviderId,
  type StreamEvent,
} from "@/lib/providers/types";
import { redact } from "@/lib/redact";

type StreamArgs = {
  provider: ProviderId;
  modelId: string;
  key: string;
  messages: ChatMessage[];
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  temperature?: number;
};

export async function* streamChat(args: StreamArgs): AsyncGenerator<StreamEvent> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const spec = PROVIDERS[args.provider];
  try {
    if (spec.kind === "anthropic") yield* streamAnthropic(args, fetchImpl);
    else if (spec.kind === "gemini") yield* streamGemini(args, fetchImpl);
    else if (spec.kind === "azure") yield* streamAzure(args, fetchImpl);
    else if (spec.kind === "bedrock") yield* streamBedrock(args, fetchImpl);
    else if (spec.kind === "vertex") yield* streamVertex(args, fetchImpl);
    else if (spec.kind === "openai") yield* streamOpenAI(args, fetchImpl);
    else throw new ProviderError(`${spec.label} does not serve chat completions.`, 400, args.provider, false);
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    const message = error instanceof Error ? error.message : "stream failed";
    throw new ProviderError(redact(message), 0, args.provider, true);
  }
}

export async function completeChat(args: StreamArgs): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const spec = PROVIDERS[args.provider];
  if (spec.kind === "openai" || spec.kind === "azure") return spec.kind === "azure" ? completeAzure(args, fetchImpl) : completeOpenAI(args, fetchImpl);
  if (spec.kind === "anthropic") return completeAnthropic(args, fetchImpl);
  if (spec.kind === "gemini") return completeGemini(args, fetchImpl);
  let text = "";
  let promptTokens = 0;
  let completionTokens = 0;
  for await (const event of streamChat(args)) {
    if (event.type === "delta") text += event.text;
    if (event.type === "usage") {
      promptTokens += event.usage.promptTokens;
      completionTokens += event.usage.completionTokens;
    }
  }
  return { text, promptTokens, completionTokens };
}

function openAiTarget(provider: ProviderId, rawKey: string) {
  const spec = PROVIDERS[provider];
  const cred = unpackCredential(rawKey);
  const base = (cred.baseUrl || spec.base || "").replace(/\/$/, "");
  return { spec, secret: cred.key, base, cred };
}

async function* streamOpenAI(args: StreamArgs, fetchImpl: FetchLike): AsyncGenerator<StreamEvent> {
  const { spec, secret, base } = openAiTarget(args.provider, args.key);
  const response = await fetchImpl(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, secret) },
    body: JSON.stringify({
      model: args.modelId,
      messages: toOpenAI(args.messages),
      stream: true,
      stream_options: { include_usage: true },
      temperature: args.temperature ?? 0.7,
    }),
    signal: args.signal,
  });
  if (!response.ok || !response.body) throw await asError(response, args.provider);
  for await (const event of readSseEvents(response.body)) {
    if (event.data === "[DONE]") return;
    const json = parseJson(event.data);
    const delta = openAiDelta(json);
    if (delta.text) yield { type: "delta", text: delta.text };
    if (delta.usage) yield { type: "usage", usage: delta.usage };
  }
}

async function completeOpenAI(args: StreamArgs, fetchImpl: FetchLike) {
  const { spec, secret, base } = openAiTarget(args.provider, args.key);
  const response = await fetchImpl(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, secret) },
    body: JSON.stringify({
      model: args.modelId,
      messages: toOpenAI(args.messages),
      temperature: args.temperature ?? 0.4,
    }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, args.provider);
  const json = await response.json();
  const delta = openAiDelta(json);
  return {
    text: delta.text,
    promptTokens: delta.usage?.promptTokens ?? 0,
    completionTokens: delta.usage?.completionTokens ?? 0,
  };
}

async function* streamAnthropic(args: StreamArgs, fetchImpl: FetchLike): AsyncGenerator<StreamEvent> {
  const spec = PROVIDERS.anthropic;
  const response = await fetchImpl(`${spec.base}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, args.key) },
    body: JSON.stringify({
      model: args.modelId,
      max_tokens: 4096,
      system: anthropicSystem(args.messages),
      messages: toAnthropic(args.messages),
      stream: true,
      temperature: args.temperature ?? 0.7,
    }),
    signal: args.signal,
  });
  if (!response.ok || !response.body) throw await asError(response, args.provider);
  for await (const event of readSseEvents(response.body)) {
    const delta = anthropicDelta(event.event, parseJson(event.data));
    if (delta.text) yield { type: "delta", text: delta.text };
    if (delta.usage) yield { type: "usage", usage: delta.usage };
  }
}

async function completeAnthropic(args: StreamArgs, fetchImpl: FetchLike) {
  const spec = PROVIDERS.anthropic;
  const response = await fetchImpl(`${spec.base}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, args.key) },
    body: JSON.stringify({
      model: args.modelId,
      max_tokens: 4096,
      system: anthropicSystem(args.messages),
      messages: toAnthropic(args.messages),
      temperature: args.temperature ?? 0.4,
    }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, args.provider);
  const parsed = anthropicCompleteText(await response.json());
  return {
    text: parsed.text,
    promptTokens: parsed.usage?.promptTokens ?? 0,
    completionTokens: parsed.usage?.completionTokens ?? 0,
  };
}

async function geminiPost(key: string, path: string, body: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const root = `https://generativelanguage.googleapis.com/v1beta/${path}`;
  const attempts = [
    { url: root, headers: { "x-goog-api-key": key } },
    { url: root, headers: { Authorization: `Bearer ${key}` } },
    { url: `${root}${root.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`, headers: {} as Record<string, string> },
  ];
  let last: Response | null = null;
  for (const attempt of attempts) {
    const response = await fetchImpl(attempt.url, { method: "POST", headers: { "Content-Type": "application/json", ...attempt.headers }, body, signal });
    if (response.status !== 401 && response.status !== 403) return response;
    last = response;
  }
  return last as Response;
}

async function* streamGemini(args: StreamArgs, fetchImpl: FetchLike): AsyncGenerator<StreamEvent> {
  const response = await geminiPost(
    args.key,
    `models/${encodeURIComponent(args.modelId)}:streamGenerateContent?alt=sse`,
    JSON.stringify(geminiBody(args.messages, args.temperature ?? 0.7)),
    fetchImpl,
    args.signal,
  );
  if (!response.ok || !response.body) throw await asError(response, args.provider);
  for await (const event of readSseEvents(response.body)) {
    const delta = geminiText(parseJson(event.data));
    if (delta.text) yield { type: "delta", text: delta.text };
    if (delta.usage) yield { type: "usage", usage: delta.usage };
  }
}

async function completeGemini(args: StreamArgs, fetchImpl: FetchLike) {
  const response = await geminiPost(
    args.key,
    `models/${encodeURIComponent(args.modelId)}:generateContent`,
    JSON.stringify(geminiBody(args.messages, args.temperature ?? 0.4)),
    fetchImpl,
    args.signal,
  );
  if (!response.ok) throw await asError(response, args.provider);
  const delta = geminiText(await response.json());
  return {
    text: delta.text,
    promptTokens: delta.usage?.promptTokens ?? 0,
    completionTokens: delta.usage?.completionTokens ?? 0,
  };
}

async function* streamAzure(args: StreamArgs, fetchImpl: FetchLike): AsyncGenerator<StreamEvent> {
  const { cred, secret } = openAiTarget(args.provider, args.key);
  const endpoint = (cred.baseUrl || "").replace(/\/$/, "");
  const response = await fetchImpl(`${endpoint}/openai/deployments/${encodeURIComponent(args.modelId)}/chat/completions?api-version=2024-10-21`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-key": secret },
    body: JSON.stringify({ messages: toOpenAI(args.messages), stream: true, temperature: args.temperature ?? 0.7 }),
    signal: args.signal,
  });
  if (!response.ok || !response.body) throw await asError(response, args.provider);
  for await (const event of readSseEvents(response.body)) {
    if (event.data === "[DONE]") return;
    const delta = openAiDelta(parseJson(event.data));
    if (delta.text) yield { type: "delta", text: delta.text };
    if (delta.usage) yield { type: "usage", usage: delta.usage };
  }
}

async function completeAzure(args: StreamArgs, fetchImpl: FetchLike) {
  let text = "";
  let promptTokens = 0;
  let completionTokens = 0;
  for await (const event of streamAzure(args, fetchImpl)) {
    if (event.type === "delta") text += event.text;
    if (event.type === "usage") {
      promptTokens += event.usage.promptTokens;
      completionTokens += event.usage.completionTokens;
    }
  }
  return { text, promptTokens, completionTokens };
}

async function* streamBedrock(args: StreamArgs, fetchImpl: FetchLike): AsyncGenerator<StreamEvent> {
  const { secret, cred } = openAiTarget(args.provider, args.key);
  const region = cred.region || "us-east-1";
  const url = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(args.modelId)}/converse`;
  const body = JSON.stringify({
    messages: args.messages.filter((message) => message.role !== "system").map((message) => ({ role: message.role === "assistant" ? "assistant" : "user", content: [{ text: message.content }] })),
    system: args.messages.filter((message) => message.role === "system").map((message) => ({ text: message.content })),
  });
  const signed = signAws({ method: "POST", url, body, region, service: "bedrock", accessKeyId: secret, secretAccessKey: cred.secret || "" });
  const response = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json", ...signed }, body, signal: args.signal });
  if (!response.ok) throw await asError(response, args.provider);
  const json = (await response.json()) as { output?: { message?: { content?: { text?: string }[] } } };
  const text = json.output?.message?.content?.map((part) => part.text || "").join("") || "";
  if (text) yield { type: "delta", text };
}

async function* streamVertex(args: StreamArgs, fetchImpl: FetchLike): AsyncGenerator<StreamEvent> {
  const { token, project } = await vertexAccessToken(args.key, fetchImpl);
  const url = `https://us-central1-aiplatform.googleapis.com/v1/projects/${project}/locations/us-central1/publishers/google/models/${encodeURIComponent(args.modelId)}:generateContent`;
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(geminiBody(args.messages, args.temperature ?? 0.7)),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, args.provider);
  const delta = geminiText(await response.json());
  if (delta.text) yield { type: "delta", text: delta.text };
  if (delta.usage) yield { type: "usage", usage: delta.usage };
}

function toOpenAI(messages: ChatMessage[]) {
  return messages.map((message) => {
    if (!message.images?.length) return { role: message.role, content: message.content };
    return {
      role: message.role,
      content: [
        ...(message.content ? [{ type: "text", text: message.content }] : []),
        ...message.images.map((image) => ({
          type: "image_url",
          image_url: { url: `data:${image.mime};base64,${image.data}` },
        })),
      ],
    };
  });
}

function toAnthropic(messages: ChatMessage[]) {
  return messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: [
        ...(message.content ? [{ type: "text", text: message.content }] : []),
        ...(message.images ?? []).map((image) => ({
          type: "image",
          source: { type: "base64", media_type: image.mime, data: image.data },
        })),
      ],
    }));
}

function geminiBody(messages: ChatMessage[], temperature: number) {
  const system = systemText(messages);
  return {
    systemInstruction: system ? { parts: [{ text: system }] } : undefined,
    contents: messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [
          ...(message.content ? [{ text: message.content }] : []),
          ...(message.images ?? []).map((image) => ({ inlineData: { mimeType: image.mime, data: image.data } })),
        ],
      })),
    generationConfig: { temperature },
  };
}

function systemText(messages: ChatMessage[]) {
  return messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
}

/** Anthropic prompt caching: the stable system prefix is marked ephemeral so repeat turns reuse it. */
function anthropicSystem(messages: ChatMessage[]) {
  const text = systemText(messages);
  if (!text) return undefined;
  return [{ type: "text", text, cache_control: { type: "ephemeral" } }];
}

function parseJson(data: string) {
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return null;
  }
}

async function asError(response: Response, provider: string) {
  const text = redact(await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
  const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
  return new ProviderError(`${provider} returned ${response.status}. ${text}`.trim(), response.status, provider, retryable);
}
