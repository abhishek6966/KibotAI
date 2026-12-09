import { authHeaders, PROVIDERS } from "@/lib/providers/catalog";
import { unpackCredential } from "@/lib/providers/credential";
import { refineImagePrompt, shouldRetryImage, sniffImage } from "@/lib/providers/image-check";
import { ProviderError, type FetchLike, type ProviderId } from "@/lib/providers/types";
import { redact } from "@/lib/redact";

export type GeneratedFile = { mime: string; bytes: Buffer; prompt: string };

const SIZE: Record<string, { openai: string; width: number; height: number }> = {
  "1:1": { openai: "1024x1024", width: 1024, height: 1024 },
  "16:9": { openai: "1792x1024", width: 1792, height: 1024 },
  "9:16": { openai: "1024x1792", width: 1024, height: 1792 },
  "4:3": { openai: "1024x1024", width: 1024, height: 768 },
  "3:4": { openai: "1024x1792", width: 768, height: 1024 },
};

export async function generateImage(args: {
  provider: ProviderId;
  modelId: string;
  key: string;
  prompt: string;
  ratio?: string;
  seed?: number;
  negative?: string;
  count?: number;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
}): Promise<GeneratedFile> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const ratio = SIZE[args.ratio ?? "1:1"] ?? SIZE["1:1"];
  args.onStatus?.(`Calling ${PROVIDERS[args.provider]?.label || args.provider}`);
  try {
    if (args.provider === "google") return await geminiImage(args, fetchImpl, args.ratio ?? "1:1");
    if (args.provider === "fal") return await falImage(args, fetchImpl, ratio);
    if (args.provider === "replicate") return await replicateImage(args, fetchImpl);
    if (args.provider === "stability") return await stabilityImage(args, fetchImpl);
    if (args.provider === "huggingface" && /flux|stable|sdxl|sd3|diffusion|image/i.test(args.modelId)) return await huggingfaceImage(args, fetchImpl);
    if (PROVIDERS[args.provider].kind === "openai") return await openAiImage(args, fetchImpl, ratio.openai);
    if (PROVIDERS[args.provider].kind === "image") return await providerImage(args, fetchImpl);
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(redact(error instanceof Error ? error.message : "image failed"), 0, args.provider, true);
  }
  throw new ProviderError(`${PROVIDERS[args.provider].label} has no image adapter.`, 400, args.provider, false);
}

export async function editImage(args: {
  provider: ProviderId;
  modelId: string;
  key: string;
  prompt: string;
  image: Buffer;
  mime: string;
  mask?: Buffer;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<GeneratedFile> {
  const fetchImpl = args.fetchImpl ?? fetch;
  if (args.provider === "openai" || args.provider === "openrouter") {
    const spec = PROVIDERS[args.provider];
    const form = new FormData();
    form.set("model", args.modelId);
    form.set("prompt", args.prompt);
    form.set("image", new Blob([new Uint8Array(args.image)], { type: args.mime }), "image.png");
    if (args.mask) form.set("mask", new Blob([new Uint8Array(args.mask)], { type: "image/png" }), "mask.png");
    const response = await fetchImpl(`${spec.base}/images/edits`, {
      method: "POST",
      headers: authHeaders(spec, args.key),
      body: form,
      signal: args.signal,
    });
    if (!response.ok) throw await asError(response, args.provider);
    return { ...(await fileFromImageJson(await response.json(), fetchImpl)), prompt: args.prompt };
  }
  if (args.provider === "google") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.modelId)}:generateContent`;
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": args.key },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: args.prompt },
              { inlineData: { mimeType: args.mime, data: args.image.toString("base64") } },
              ...(args.mask ? [{ inlineData: { mimeType: "image/png", data: args.mask.toString("base64") } }, { text: "The second image is a mask. Edit only the masked region." }] : []),
            ],
          },
        ],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
      signal: args.signal,
    });
    if (!response.ok) throw await asError(response, args.provider);
    const file = fileFromGemini(await response.json());
    if (!file) throw new ProviderError("The model replied without an image.", 502, args.provider, true);
    return { ...file, prompt: args.prompt };
  }
  throw new ProviderError("This model cannot edit images. Switch to an OpenAI or Gemini image model.", 400, args.provider, false);
}

async function providerImage(args: { provider: ProviderId; modelId: string; key: string; prompt: string; signal?: AbortSignal; seed?: number; negative?: string }, fetchImpl: FetchLike): Promise<GeneratedFile> {
  const spec = PROVIDERS[args.provider];
  const cred = unpackCredential(args.key);
  if (!spec.imageUrl) throw new ProviderError(`${spec.label} has no image adapter.`, 400, args.provider, false);
  const response = await fetchImpl(spec.imageUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, image/*", ...authHeaders(spec, cred.key) },
    body: JSON.stringify({ prompt: args.prompt, model: args.modelId, output_format: "png", seed: args.seed, negative_prompt: args.negative }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, args.provider);
  const mime = response.headers.get("content-type") || "";
  if (mime.startsWith("image/")) return { mime, bytes: Buffer.from(await response.arrayBuffer()), prompt: args.prompt };
  return { ...(await fileFromImageJson(await response.json(), fetchImpl)), prompt: args.prompt };
}

async function openAiImage(args: { provider: ProviderId; modelId: string; key: string; prompt: string; signal?: AbortSignal; count?: number }, fetchImpl: FetchLike, size: string) {
  const spec = PROVIDERS[args.provider];
  const cred = unpackCredential(args.key);
  const base = (cred.baseUrl || spec.base || "").replace(/\/$/, "");
  const response = await fetchImpl(`${base}/images/generations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, cred.key) },
    body: JSON.stringify({ model: args.modelId, prompt: args.prompt, size, n: Math.min(4, Math.max(1, args.count || 1)), response_format: "b64_json" }),
    signal: args.signal,
  });
  if (!response.ok) {
    const retry = await fetchImpl(`${base}/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(spec, cred.key) },
      body: JSON.stringify({ model: args.modelId, prompt: args.prompt, size, n: 1 }),
      signal: args.signal,
    });
    if (!retry.ok) throw await asError(retry, args.provider);
    return { ...(await fileFromImageJson(await retry.json(), fetchImpl)), prompt: args.prompt };
  }
  return { ...(await fileFromImageJson(await response.json(), fetchImpl)), prompt: args.prompt };
}

/** One retry with a tighter prompt when the provider returns a non-image body. */
export async function generateImageChecked(args: Parameters<typeof generateImage>[0]): Promise<GeneratedFile> {
  let prompt = args.prompt;
  let last: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    args.onStatus?.(attempt === 0 ? "Calling the image model" : "Retrying with a clearer prompt");
    try {
      const file = await generateImage({ ...args, prompt });
      const mime = sniffImage(file.bytes);
      if (!mime) {
        last = new ProviderError("The provider returned a file that is not an image.", 502, args.provider, true);
        if (shouldRetryImage(false, attempt)) {
          prompt = refineImagePrompt(args.prompt, attempt + 1);
          continue;
        }
        throw last;
      }
      args.onStatus?.("Checking the file");
      return { ...file, mime };
    } catch (error) {
      last = error instanceof Error ? error : new Error("image failed");
      if (!shouldRetryImage(false, attempt)) throw last;
      prompt = refineImagePrompt(args.prompt, attempt + 1);
    }
  }
  throw last ?? new ProviderError("Image generation failed.", 502, args.provider, true);
}

async function stabilityImage(args: { key: string; prompt: string; ratio?: string; signal?: AbortSignal }, fetchImpl: FetchLike): Promise<GeneratedFile> {
  const spec = PROVIDERS.stability;
  const form = new FormData();
  form.set("prompt", args.prompt);
  form.set("output_format", "png");
  form.set("aspect_ratio", args.ratio && args.ratio in SIZE ? args.ratio : "1:1");
  const response = await fetchImpl(spec.imageUrl || "", {
    method: "POST",
    headers: { Accept: "image/*", Authorization: `Bearer ${unpackCredential(args.key).key}` },
    body: form,
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "stability");
  const mime = response.headers.get("content-type") || "";
  if (mime.startsWith("image/")) return { mime, bytes: Buffer.from(await response.arrayBuffer()), prompt: args.prompt };
  return { ...(await fileFromImageJson(await response.json(), fetchImpl)), prompt: args.prompt };
}

async function huggingfaceImage(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike): Promise<GeneratedFile> {
  const response = await fetchImpl(`https://router.huggingface.co/hf-inference/models/${encodeURIComponent(args.modelId)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${unpackCredential(args.key).key}`, "Content-Type": "application/json", Accept: "image/png, application/json" },
    body: JSON.stringify({ inputs: args.prompt }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "huggingface");
  const mime = response.headers.get("content-type") || "";
  if (mime.startsWith("image/")) return { mime, bytes: Buffer.from(await response.arrayBuffer()), prompt: args.prompt };
  return { ...(await fileFromImageJson(await response.json(), fetchImpl)), prompt: args.prompt };
}

async function geminiImage(
  args: { provider: ProviderId; modelId: string; key: string; prompt: string; signal?: AbortSignal },
  fetchImpl: FetchLike,
  ratioLabel = "1:1",
) {
  const id = args.modelId.toLowerCase();
  const aspect = ["1:1", "16:9", "9:16", "4:3", "3:4"].includes(ratioLabel) ? ratioLabel : "1:1";
  if (id.includes("imagen")) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.modelId)}:predict`;
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": args.key },
      body: JSON.stringify({ instances: [{ prompt: args.prompt }], parameters: { sampleCount: 1, aspectRatio: aspect } }),
      signal: args.signal,
    });
    if (!response.ok) throw await asError(response, args.provider);
    const json = (await response.json()) as { predictions?: { bytesBase64Encoded?: string; mimeType?: string }[] };
    const encoded = json.predictions?.[0]?.bytesBase64Encoded;
    if (!encoded) throw new ProviderError("Imagen returned no image.", 502, "google", true);
    return { mime: json.predictions?.[0]?.mimeType || "image/png", bytes: Buffer.from(encoded, "base64"), prompt: args.prompt };
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(args.modelId)}:generateContent`;
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": args.key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: args.prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"] },
    }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, args.provider);
  const file = fileFromGemini(await response.json());
  if (!file) throw new ProviderError("Gemini returned no image.", 502, "google", true);
  return { ...file, prompt: args.prompt };
}

async function falImage(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike, ratio: { width: number; height: number }) {
  const response = await fetchImpl(`https://fal.run/${args.modelId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${args.key}` },
    body: JSON.stringify({ prompt: args.prompt, image_size: { width: ratio.width, height: ratio.height } }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "fal");
  const json = (await response.json()) as { images?: { url?: string }[] };
  const url = json.images?.[0]?.url;
  if (!url) throw new ProviderError("Fal returned no image.", 502, "fal", true);
  return { ...(await download(url, fetchImpl)), prompt: args.prompt };
}

async function replicateImage(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const response = await fetchImpl(`https://api.replicate.com/v1/models/${args.modelId}/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${args.key}`, Prefer: "wait" },
    body: JSON.stringify({ input: { prompt: args.prompt } }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "replicate");
  const json = (await response.json()) as { output?: string | string[]; status?: string; urls?: { get?: string } };
  let output = json.output;
  if (!output && json.urls?.get) {
    const polled = await pollJson(json.urls.get, args.key, fetchImpl, args.signal);
    output = polled.output as string | string[] | undefined;
  }
  const url = Array.isArray(output) ? output[0] : output;
  if (!url || typeof url !== "string") throw new ProviderError("Replicate returned no image.", 502, "replicate", true);
  return { ...(await download(url, fetchImpl)), prompt: args.prompt };
}

async function fileFromImageJson(json: unknown, fetchImpl: FetchLike) {
  const row = json as { data?: { b64_json?: string; url?: string }[] };
  const first = row.data?.[0];
  if (first?.b64_json) return { mime: "image/png", bytes: Buffer.from(first.b64_json, "base64") };
  if (first?.url) return download(first.url, fetchImpl);
  throw new ProviderError("The image response had no file.", 502, "openai", true);
}

function fileFromGemini(json: unknown) {
  const row = json as { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] };
  for (const part of row.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) return { mime: part.inlineData.mimeType || "image/png", bytes: Buffer.from(part.inlineData.data, "base64") };
  }
  return null;
}

async function download(url: string, fetchImpl: FetchLike) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new ProviderError("Could not download the generated file.", response.status, "media", true);
  const mime = response.headers.get("content-type") || "image/png";
  return { mime, bytes: Buffer.from(await response.arrayBuffer()) };
}

async function pollJson(url: string, key: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  for (let i = 0; i < 20; i += 1) {
    const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${key}` }, signal });
    if (!response.ok) throw await asError(response, "replicate");
    const json = (await response.json()) as { status?: string; output?: unknown };
    if (json.status === "succeeded" || json.output) return json;
    if (json.status === "failed" || json.status === "canceled") throw new ProviderError("Replicate failed the prediction.", 502, "replicate", true);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new ProviderError("Replicate timed out.", 504, "replicate", true);
}

async function asError(response: Response, provider: string) {
  const text = redact(await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
  return new ProviderError(`${provider} returned ${response.status}. ${text}`.trim(), response.status, provider, response.status >= 500 || response.status === 429);
}
