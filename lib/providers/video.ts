import { authHeaders, PROVIDERS } from "@/lib/providers/catalog";
import { unpackCredential } from "@/lib/providers/credential";
import { ProviderError, type FetchLike, type ProviderId } from "@/lib/providers/types";
import { redact } from "@/lib/redact";

export type GeneratedVideo = { mime: string; bytes: Buffer };

export const NVIDIA_VIDEO_URL = "https://ai.api.nvidia.com/v1/cosmos/nvidia/cosmos3-nano";
export const GEMINI_VIDEO_MODELS = ["veo-3.0-generate-preview", "veo-2.0-generate-001", "veo-3.1-generate-preview"] as const;
export const HF_VIDEO_MODELS = ["Lightricks/LTX-Video", "Wan-AI/Wan2.1-T2V-1.3B"] as const;

export function sniffVideo(bytes: Uint8Array | Buffer): string | null {
  if (bytes.length >= 12 && String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === "ftyp") return "video/mp4";
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  return null;
}

export function enhanceVideoPrompt(prompt: string) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  return `Cinematic photoreal footage, 24fps, natural camera motion, sharp subject, rich lighting, no watermark, no subtitles, no text overlay. ${clean}`.slice(0, 4000);
}

export async function generateVideo(args: {
  provider: ProviderId | "pollinations";
  modelId: string;
  key: string;
  prompt: string;
  seconds?: number;
  ratio?: string;
  quality?: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<GeneratedVideo> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const prompt = enhanceVideoPrompt(args.prompt);
  try {
    if (args.provider === "pollinations") return await pollinationsVideo({ ...args, prompt }, fetchImpl);
    if (args.provider === "nvidia" || args.modelId.toLowerCase().includes("cosmos")) return await nvidiaCosmos({ ...args, prompt }, fetchImpl);
    if (args.provider === "google" || args.modelId.toLowerCase().includes("veo")) return await geminiVeo({ ...args, prompt }, fetchImpl);
    if (args.provider === "huggingface") return await huggingfaceVideo({ ...args, prompt }, fetchImpl);
    if (args.provider === "openai" || args.modelId.toLowerCase().includes("sora")) return await openAiVideo({ ...args, prompt }, fetchImpl);
    if (args.provider === "fal") return await falVideo({ ...args, prompt }, fetchImpl);
    if (args.provider === "replicate") return await replicateVideo({ ...args, prompt }, fetchImpl);
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(redact(error instanceof Error ? error.message : "video failed"), 0, args.provider, true);
  }
  throw new ProviderError("This provider has no video adapter yet.", 400, args.provider, false);
}

export async function nvidiaCosmos(
  args: { key: string; prompt: string; seconds?: number; ratio?: string; quality?: string; signal?: AbortSignal },
  fetchImpl: FetchLike,
): Promise<GeneratedVideo> {
  const key = unpackCredential(args.key).key;
  const seconds = args.seconds ?? 5;
  const portrait = args.ratio === "9:16";
  const attempts = [
    { resolution: portrait ? "720_9_16" : "720_16_9", num_frames: Math.min(121, Math.max(25, seconds * 24)), fps: 24, num_inference_steps: 35 },
    { resolution: portrait ? "480_9_16" : "480_16_9", num_frames: Math.min(49, Math.max(25, seconds * 10)), fps: 24, num_inference_steps: 28 },
  ];
  const errors: string[] = [];
  for (const extra of attempts) {
    const response = await fetchImpl(NVIDIA_VIDEO_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ model_mode: "text2video", prompt: args.prompt, ...extra }),
      signal: args.signal,
    });
    if (!response.ok) {
      errors.push(`${response.status}`);
      if (response.status === 401 || response.status === 403) throw await asError(response, "nvidia");
      continue;
    }
    const json = (await response.json()) as { b64_video?: string; video?: string };
    const encoded = json.b64_video || json.video;
    if (!encoded) {
      errors.push("empty");
      continue;
    }
    const bytes = Buffer.from(encoded.replace(/^data:video\/[a-z0-9+]+;base64,/, ""), "base64");
    const mime = sniffVideo(bytes) || "video/mp4";
    if (!sniffVideo(bytes) && bytes.length < 32) {
      errors.push("not mp4");
      continue;
    }
    return { mime, bytes };
  }
  throw new ProviderError(`NVIDIA Cosmos returned no video. ${errors.join("; ")}`.trim(), 502, "nvidia", true);
}

export const POLLINATIONS_VIDEO_MODELS = ["lightricks/ltx-2.5-fast", "alibaba/wan-2.2-fast", "lightricks/ltx-2.5-pro"] as const;

export function pollinationsVideoUrl(prompt: string, seconds = 4, ratio = "16:9", model: string = POLLINATIONS_VIDEO_MODELS[0]) {
  const encoded = encodeURIComponent(prompt.replace(/\s+/g, " ").trim().slice(0, 400) || "cinematic clip");
  const aspect = ratio === "9:16" ? "9:16" : ratio === "1:1" ? "1:1" : "16:9";
  return `https://gen.pollinations.ai/video/${encoded}?model=${encodeURIComponent(model)}&duration=${Math.min(8, Math.max(2, seconds))}&aspectRatio=${encodeURIComponent(aspect)}&audio=false`;
}

export async function pollinationsVideo(
  args: { prompt: string; seconds?: number; ratio?: string; key?: string; signal?: AbortSignal; modelId?: string },
  fetchImpl: FetchLike,
): Promise<GeneratedVideo> {
  const headers: Record<string, string> = {
    Accept: "video/mp4,video/*,application/octet-stream",
    "User-Agent": "KibotAI/0.1",
    Referer: "https://kibotai.app/",
  };
  if (args.key) headers.Authorization = `Bearer ${unpackCredential(args.key).key}`;
  const models = [args.modelId, ...POLLINATIONS_VIDEO_MODELS].filter((item, index, all): item is string => Boolean(item) && all.indexOf(item) === index);
  const errors: string[] = [];
  for (const model of models) {
    const url = pollinationsVideoUrl(args.prompt, args.seconds, args.ratio, model);
    const response = await fetchImpl(url, { headers, signal: args.signal });
    if (!response.ok) {
      errors.push(`${model} ${response.status}`);
      continue;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!sniffVideo(bytes)) {
      errors.push(`${model} not mp4`);
      continue;
    }
    const mime = sniffVideo(bytes) || "video/mp4";
    return { mime, bytes };
  }
  throw new ProviderError(`Pollinations did not return an MP4. ${errors.join("; ")}`.trim(), 502, "pollinations", true);
}

export async function huggingfaceVideo(
  args: { modelId: string; key: string; prompt: string; signal?: AbortSignal },
  fetchImpl: FetchLike,
): Promise<GeneratedVideo> {
  const key = unpackCredential(args.key).key;
  const models = args.modelId && !args.modelId.includes("video") && !args.modelId.includes("LTX") && !args.modelId.includes("Wan")
    ? HF_VIDEO_MODELS
    : [args.modelId, ...HF_VIDEO_MODELS];
  const errors: string[] = [];
  for (const modelId of [...new Set(models)]) {
    const urls = [
      `https://router.huggingface.co/hf-inference/models/${encodeURIComponent(modelId)}`,
      `https://router.huggingface.co/fal-ai/${encodeURIComponent(modelId)}`,
    ];
    for (const url of urls) {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "video/mp4,application/json" },
        body: JSON.stringify({ inputs: args.prompt, prompt: args.prompt }),
        signal: args.signal,
      });
      if (!response.ok) {
        errors.push(`${modelId} ${response.status}`);
        if (response.status === 401 || response.status === 403) throw await asError(response, "huggingface");
        continue;
      }
      const mime = response.headers.get("content-type") || "";
      if (mime.startsWith("video/") || mime.includes("octet-stream")) {
        const bytes = Buffer.from(await response.arrayBuffer());
        if (sniffVideo(bytes)) return { mime: sniffVideo(bytes) || "video/mp4", bytes };
      }
      const json = (await response.json().catch(() => null)) as { video?: string; url?: string } | null;
      const encoded = json?.video;
      if (encoded && encoded.length > 32) {
        const bytes = Buffer.from(encoded.replace(/^data:video\/[a-z0-9+]+;base64,/, ""), "base64");
        if (sniffVideo(bytes) || bytes.length > 32) return { mime: "video/mp4", bytes };
      }
      if (json?.url) {
        const file = await fetchImpl(json.url, { signal: args.signal });
        if (file.ok) {
          const bytes = Buffer.from(await file.arrayBuffer());
          if (sniffVideo(bytes)) return { mime: sniffVideo(bytes) || "video/mp4", bytes };
        }
      }
      errors.push(`${modelId} empty`);
    }
  }
  throw new ProviderError(`Hugging Face returned no video. ${errors.join("; ")}`.trim(), 502, "huggingface", true);
}

async function geminiVeo(args: { modelId: string; key: string; prompt: string; seconds?: number; ratio?: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const modelId = /veo/i.test(args.modelId) ? args.modelId : GEMINI_VIDEO_MODELS[0];
  const start = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:predictLongRunning?key=${encodeURIComponent(unpackCredential(args.key).key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt: args.prompt }],
        parameters: { aspectRatio: args.ratio && args.ratio !== "Auto" ? args.ratio : "16:9", durationSeconds: args.seconds ?? 5 },
      }),
      signal: args.signal,
    },
  );
  if (!start.ok) throw await asError(start, "google");
  const operation = (await start.json()) as { name?: string };
  if (!operation.name) throw new ProviderError("Veo did not return an operation.", 502, "google", true);
  for (let i = 0; i < 40; i += 1) {
    if (args.signal?.aborted) throw new ProviderError("Cancelled.", 499, "google", false);
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const poll = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/${operation.name}?key=${encodeURIComponent(unpackCredential(args.key).key)}`, { signal: args.signal });
    if (!poll.ok) throw await asError(poll, "google");
    const json = (await poll.json()) as {
      done?: boolean;
      error?: { message?: string };
      response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string; encodedVideo?: string } }[] } };
    };
    if (json.error?.message) throw new ProviderError(redact(json.error.message), 502, "google", true);
    if (!json.done) continue;
    const video = json.response?.generateVideoResponse?.generatedSamples?.[0]?.video;
    if (video?.encodedVideo) return { mime: "video/mp4", bytes: Buffer.from(video.encodedVideo, "base64") };
    if (video?.uri) {
      const file = await fetchImpl(video.uri, { headers: { "x-goog-api-key": unpackCredential(args.key).key }, signal: args.signal });
      if (!file.ok) throw await asError(file, "google");
      const bytes = Buffer.from(await file.arrayBuffer());
      return { mime: sniffVideo(bytes) || file.headers.get("content-type") || "video/mp4", bytes };
    }
    throw new ProviderError("Veo finished without a video file.", 502, "google", true);
  }
  throw new ProviderError("Veo timed out. Try a shorter clip.", 504, "google", true);
}

async function openAiVideo(args: { modelId: string; key: string; prompt: string; seconds?: number; quality?: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const spec = PROVIDERS.openai;
  const created = await fetchImpl(`${spec.base}/videos`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(spec, args.key) },
    body: JSON.stringify({
      model: args.modelId,
      prompt: args.prompt,
      seconds: String(args.seconds ?? 5),
      size: args.quality === "720P" || args.quality === "1080P" ? "1280x720" : "854x480",
    }),
    signal: args.signal,
  });
  if (!created.ok) throw await asError(created, "openai");
  const job = (await created.json()) as { id?: string; status?: string };
  if (!job.id) throw new ProviderError("Sora did not return a job id.", 502, "openai", true);
  for (let i = 0; i < 40; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const poll = await fetchImpl(`${spec.base}/videos/${job.id}`, { headers: authHeaders(spec, args.key), signal: args.signal });
    if (!poll.ok) throw await asError(poll, "openai");
    const status = (await poll.json()) as { status?: string };
    if (status.status === "failed") throw new ProviderError("Video generation failed.", 502, "openai", true);
    if (status.status && status.status !== "completed" && status.status !== "succeeded") continue;
    const content = await fetchImpl(`${spec.base}/videos/${job.id}/content`, { headers: authHeaders(spec, args.key), signal: args.signal });
    if (!content.ok) throw await asError(content, "openai");
    const bytes = Buffer.from(await content.arrayBuffer());
    return { mime: sniffVideo(bytes) || content.headers.get("content-type") || "video/mp4", bytes };
  }
  throw new ProviderError("Video generation timed out.", 504, "openai", true);
}

async function falVideo(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const response = await fetchImpl(`https://fal.run/${args.modelId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Key ${args.key}` },
    body: JSON.stringify({ prompt: args.prompt }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "fal");
  const json = (await response.json()) as { video?: { url?: string } };
  if (!json.video?.url) throw new ProviderError("Fal returned no video.", 502, "fal", true);
  const file = await fetchImpl(json.video.url, { signal: args.signal });
  if (!file.ok) throw await asError(file, "fal");
  const bytes = Buffer.from(await file.arrayBuffer());
  return { mime: sniffVideo(bytes) || file.headers.get("content-type") || "video/mp4", bytes };
}

async function replicateVideo(args: { modelId: string; key: string; prompt: string; signal?: AbortSignal }, fetchImpl: FetchLike) {
  const response = await fetchImpl(`https://api.replicate.com/v1/models/${args.modelId}/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${args.key}` },
    body: JSON.stringify({ input: { prompt: args.prompt } }),
    signal: args.signal,
  });
  if (!response.ok) throw await asError(response, "replicate");
  const json = (await response.json()) as { urls?: { get?: string } };
  if (!json.urls?.get) throw new ProviderError("Replicate returned no prediction.", 502, "replicate", true);
  for (let i = 0; i < 30; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const poll = await fetchImpl(json.urls.get, { headers: { Authorization: `Bearer ${args.key}` }, signal: args.signal });
    if (!poll.ok) throw await asError(poll, "replicate");
    const body = (await poll.json()) as { status?: string; output?: string | string[] };
    if (body.status === "failed") throw new ProviderError("Replicate failed the video.", 502, "replicate", true);
    const url = Array.isArray(body.output) ? body.output[0] : body.output;
    if (body.status === "succeeded" && url) {
      const file = await fetchImpl(url, { signal: args.signal });
      if (!file.ok) throw await asError(file, "replicate");
      const bytes = Buffer.from(await file.arrayBuffer());
      return { mime: sniffVideo(bytes) || file.headers.get("content-type") || "video/mp4", bytes };
    }
  }
  throw new ProviderError("Replicate timed out.", 504, "replicate", true);
}

async function asError(response: Response, provider: string) {
  const text = redact(await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
  return new ProviderError(`${provider} returned ${response.status}. ${text}`.trim(), response.status, provider, response.status >= 500 || response.status === 429);
}
