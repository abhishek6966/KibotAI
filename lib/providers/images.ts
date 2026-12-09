import { authHeaders, PROVIDERS } from "@/lib/providers/catalog";
import { unpackCredential } from "@/lib/providers/credential";
import { refineImagePrompt, shouldRetryImage, sniffImage } from "@/lib/providers/image-check";
import { stripCornerWatermark } from "@/lib/image/strip";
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
    if (args.provider === "groq") throw new ProviderError("Groq has no image models.", 400, "groq", false);
    if (args.provider === "nvidia") return await nvidiaImage(args, fetchImpl, ratio);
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
    const key = unpackCredential(args.key).key;
    const modelId = geminiImageModelId(args.modelId);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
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
  const modelId = geminiImageModelId(args.modelId);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`;
  const key = unpackCredential(args.key).key;
  const body = {
    contents: [{ role: "user", parts: [{ text: args.prompt }] }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: aspect } },
  };
  let response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: args.signal,
  });
  if (!response.ok) {
    response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ ...body, generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }),
      signal: args.signal,
    });
  }
  if (!response.ok) throw await asError(response, args.provider);
  const file = fileFromGemini(await response.json());
  if (!file) throw new ProviderError("Gemini returned no image.", 502, "google", true);
  return { ...file, prompt: args.prompt };
}

export const GEMINI_IMAGE_MODELS = [
  "gemini-2.5-flash-image",
  "gemini-2.0-flash-preview-image-generation",
  "gemini-2.5-flash-image-preview",
] as const;

export const NVIDIA_IMAGE_URLS = {
  fluxDev: "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-dev",
  flux: "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell",
  sdxl: "https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-xl",
  sd3: "https://ai.api.nvidia.com/v1/genai/stabilityai/stable-diffusion-3-medium",
} as const;

export function geminiImageModelId(modelId: string) {
  const id = modelId.toLowerCase();
  if (id.includes("imagen")) return modelId;
  if (/image/.test(id)) return modelId;
  return GEMINI_IMAGE_MODELS[0];
}

export function nvidiaImageUrls(modelId: string) {
  const id = modelId.toLowerCase();
  if (id.includes("sdxl") || id.includes("stable-diffusion-xl")) return [NVIDIA_IMAGE_URLS.sdxl, NVIDIA_IMAGE_URLS.fluxDev, NVIDIA_IMAGE_URLS.flux, NVIDIA_IMAGE_URLS.sd3];
  if (id.includes("sd3") || id.includes("stable-diffusion-3")) return [NVIDIA_IMAGE_URLS.sd3, NVIDIA_IMAGE_URLS.fluxDev, NVIDIA_IMAGE_URLS.flux, NVIDIA_IMAGE_URLS.sdxl];
  if (id.includes("schnell")) return [NVIDIA_IMAGE_URLS.flux, NVIDIA_IMAGE_URLS.fluxDev, NVIDIA_IMAGE_URLS.sdxl, NVIDIA_IMAGE_URLS.sd3];
  if (id.includes("flux.1-dev") || id.includes("flux-dev")) return [NVIDIA_IMAGE_URLS.fluxDev, NVIDIA_IMAGE_URLS.flux, NVIDIA_IMAGE_URLS.sdxl, NVIDIA_IMAGE_URLS.sd3];
  return [NVIDIA_IMAGE_URLS.fluxDev, NVIDIA_IMAGE_URLS.flux, NVIDIA_IMAGE_URLS.sdxl, NVIDIA_IMAGE_URLS.sd3];
}

export async function nvidiaImage(
  args: { provider?: ProviderId; modelId: string; key: string; prompt: string; seed?: number; signal?: AbortSignal },
  fetchImpl: FetchLike,
  ratio: { width: number; height: number } = SIZE["1:1"],
): Promise<GeneratedFile> {
  const key = unpackCredential(args.key).key;
  const seed = Number.isFinite(args.seed) ? Math.max(0, Math.floor(args.seed as number)) : 0;
  const errors: string[] = [];
  for (const url of nvidiaImageUrls(args.modelId)) {
    const fluxDev = url.includes("flux.1-dev");
    const flux = url.includes("flux");
    const bodies = fluxDev
      ? [
          { prompt: args.prompt, height: 1280, width: 1280, cfg_scale: 3.5, mode: "base", samples: 1, seed, steps: 30 },
          { prompt: args.prompt, height: 1024, width: 1024, cfg_scale: 3.5, mode: "base", samples: 1, seed, steps: 28 },
          { prompt: args.prompt, width: 1024, height: 1024, steps: 20 },
        ]
      : flux
        ? [
            { prompt: args.prompt, height: 1024, width: 1024, cfg_scale: 0, mode: "base", samples: 1, seed, steps: 4 },
            { prompt: args.prompt, seed, width: 1024, height: 1024 },
          ]
        : [
            { prompt: args.prompt, seed, width: Math.min(1024, ratio.width), height: Math.min(1024, ratio.height) },
            { text_prompts: [{ text: args.prompt, weight: 1 }], seed, cfg_scale: 5, steps: 25 },
          ];
    for (const body of bodies) {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: args.signal,
      });
      if (!response.ok) {
        errors.push(`${url} ${response.status}`);
        if (response.status === 401 || response.status === 403) throw await asError(response, "nvidia");
        continue;
      }
      const file = bytesFromImagePayload(await response.json());
      if (file) return { ...file, prompt: args.prompt };
      errors.push(`${url} empty image`);
    }
  }
  throw new ProviderError(`NVIDIA returned no image. ${errors.join("; ")}`.trim(), 502, "nvidia", true);
}

export function pollinationsSize(ratio = "1:1") {
  if (ratio === "16:9") return { width: 1280, height: 720 };
  if (ratio === "9:16") return { width: 768, height: 1280 };
  if (ratio === "4:3") return { width: 1280, height: 960 };
  if (ratio === "3:4") return { width: 960, height: 1280 };
  return { width: 1280, height: 1280 };
}

export function pollinationsUrl(prompt: string, width = 1280, height = 1280, token?: string) {
  const encoded = encodeURIComponent(prompt.replace(/\s+/g, " ").trim().slice(0, 400) || "image");
  const auth = token ? `&token=${encodeURIComponent(token)}` : "";
  return `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&nologo=true&enhance=true&private=true&referrer=kibotai.app&model=flux${auth}`;
}

export async function pollinationsImage(
  args: { prompt: string; ratio?: string; signal?: AbortSignal; key?: string },
  fetchImpl: FetchLike = fetch,
): Promise<GeneratedFile> {
  const size = pollinationsSize(args.ratio ?? "1:1");
  const url = pollinationsUrl(args.prompt, size.width, size.height, args.key);
  const headers: Record<string, string> = {
    Accept: "image/*,application/octet-stream",
    "User-Agent": "KibotAI/0.1",
    Referer: "https://kibotai.app/",
  };
  if (args.key) headers.Authorization = `Bearer ${args.key}`;
  const response = await fetchImpl(url, { headers, signal: args.signal });
  if (!response.ok) throw new ProviderError(`Pollinations returned ${response.status}.`, response.status, "pollinations", true);
  const bytes = Buffer.from(await response.arrayBuffer());
  const mime = sniffImage(bytes) || (response.headers.get("content-type") || "").split(";")[0].trim();
  if (!sniffImage(bytes)) throw new ProviderError("Pollinations did not return an image file.", 502, "pollinations", true);
  const stripped = await stripCornerWatermark(bytes);
  return { mime: sniffImage(stripped) || (mime.startsWith("image/") ? mime : "image/jpeg"), bytes: Buffer.from(stripped) as unknown as Buffer, prompt: args.prompt };
}

export async function nvidiaImageEdit(
  args: { key: string; prompt: string; image: Buffer; mime: string; signal?: AbortSignal },
  fetchImpl: FetchLike,
): Promise<GeneratedFile> {
  const key = unpackCredential(args.key).key;
  const encoded = args.image.toString("base64");
  const dataUrl = `data:${args.mime || "image/png"};base64,${encoded}`;
  const errors: string[] = [];
  const attempts: { url: string; body: Record<string, unknown> }[] = [
    {
      url: NVIDIA_IMAGE_URLS.fluxDev,
      body: { prompt: args.prompt, image: encoded, strength: 0.55, steps: 28, width: 1024, height: 1024, cfg_scale: 3.5, mode: "base", samples: 1 },
    },
    {
      url: NVIDIA_IMAGE_URLS.fluxDev,
      body: { prompt: args.prompt, init_image: encoded, image_strength: 0.45, steps: 28, width: 1024, height: 1024 },
    },
    {
      url: NVIDIA_IMAGE_URLS.flux,
      body: { prompt: args.prompt, image: dataUrl, steps: 8, width: 1024, height: 1024 },
    },
  ];
  for (const attempt of attempts) {
    const response = await fetchImpl(attempt.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(attempt.body),
      signal: args.signal,
    });
    if (!response.ok) {
      errors.push(`${attempt.url} ${response.status}`);
      if (response.status === 401 || response.status === 403) throw await asError(response, "nvidia");
      continue;
    }
    const file = bytesFromImagePayload(await response.json());
    if (file) return { ...file, prompt: args.prompt };
    errors.push(`${attempt.url} empty`);
  }
  throw new ProviderError(`NVIDIA img2img returned no image. ${errors.join("; ")}`.trim(), 502, "nvidia", true);
}

export function bytesFromImagePayload(json: unknown): { mime: string; bytes: Buffer } | null {
  if (!json || typeof json !== "object") return null;
  const row = json as Record<string, unknown>;
  const artifacts = Array.isArray(row.artifacts) ? row.artifacts : Array.isArray(row.data) ? row.data : [];
  for (const item of artifacts) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const encoded = rec.base64 || rec.b64_json || rec.b64Json;
    if (typeof encoded === "string" && encoded.length > 32) {
      const raw = encoded.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      return { mime: "image/png", bytes: Buffer.from(raw, "base64") };
    }
  }
  if (typeof row.image === "string" && row.image.length > 32) {
    const raw = row.image.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
    return { mime: "image/png", bytes: Buffer.from(raw, "base64") };
  }
  return null;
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
  const row = json as { candidates?: { content?: { parts?: Record<string, unknown>[] } }[] };
  for (const part of row.candidates?.[0]?.content?.parts ?? []) {
    const inline = (part.inlineData || part.inline_data) as { mimeType?: string; mime_type?: string; data?: string } | undefined;
    if (inline?.data) return { mime: inline.mimeType || inline.mime_type || "image/png", bytes: Buffer.from(inline.data, "base64") };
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
