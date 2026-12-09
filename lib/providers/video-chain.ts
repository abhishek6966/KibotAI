import { PROVIDERS } from "@/lib/providers/catalog";
import { ProviderError, type FetchLike, type ProviderId } from "@/lib/providers/types";
import { redact } from "@/lib/redact";
import {
  GEMINI_VIDEO_MODELS,
  generateVideo,
  HF_VIDEO_MODELS,
  sniffVideo,
  type GeneratedVideo,
} from "@/lib/providers/video";

export type VideoAttempt = { provider: ProviderId | "pollinations"; modelId: string };

export function videoAttemptOrder(input: {
  preferred?: { provider: string; modelId?: string } | null;
  keys: Map<string, string>;
}): VideoAttempt[] {
  const out: VideoAttempt[] = [];
  const seen = new Set<string>();
  const add = (provider: string, modelId: string) => {
    const id = `${provider}:${modelId}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ provider: provider as VideoAttempt["provider"], modelId });
  };
  const preferred = input.preferred;
  if (preferred?.provider && input.keys.has(preferred.provider)) {
    add(preferred.provider, preferred.modelId || defaultVideoModel(preferred.provider));
  }
  if (input.keys.has("nvidia")) add("nvidia", "nvidia/cosmos3-nano");
  if (input.keys.has("google")) {
    for (const modelId of GEMINI_VIDEO_MODELS) add("google", modelId);
  }
  if (input.keys.has("huggingface")) {
    for (const modelId of HF_VIDEO_MODELS) add("huggingface", modelId);
  }
  if (input.keys.has("fal")) add("fal", "fal-ai/wan/v2.2");
  if (input.keys.has("replicate")) add("replicate", "lightricks/ltx-video");
  if (input.keys.has("openai")) add("openai", "sora-2");
  add("pollinations", "lightricks/ltx-2.5-fast");
  return out;
}

function defaultVideoModel(provider: string) {
  if (provider === "nvidia") return "nvidia/cosmos3-nano";
  if (provider === "google") return GEMINI_VIDEO_MODELS[0];
  if (provider === "huggingface") return HF_VIDEO_MODELS[0];
  if (provider === "openai") return "sora-2";
  if (provider === "fal") return "fal-ai/wan/v2.2";
  if (provider === "replicate") return "lightricks/ltx-video";
  return "video";
}

export function videoNeededKeys(keys: Map<string, string>) {
  const have = videoAttemptOrder({ keys }).filter((item) => item.provider !== "pollinations" || keys.has("pollinations"));
  const missing: { provider: string; label: string; why: string }[] = [];
  if (!keys.has("nvidia")) missing.push({ provider: "nvidia", label: "NVIDIA NIM", why: "Cosmos 720p text-to-video" });
  if (!keys.has("google")) missing.push({ provider: "google", label: "Google Gemini", why: "Veo, if the key allows video" });
  if (!keys.has("huggingface")) missing.push({ provider: "huggingface", label: "Hugging Face", why: "LTX / Wan video inference" });
  return { have, missing };
}

export async function generateVideoChain(args: {
  prompt: string;
  seconds?: number;
  ratio?: string;
  quality?: string;
  preferred?: { provider: string; modelId?: string } | null;
  keys: Map<string, string>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
}): Promise<GeneratedVideo & { provider: string; modelId: string }> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const attempts = videoAttemptOrder({ preferred: args.preferred, keys: args.keys });
  const failures: string[] = [];
  for (const attempt of attempts) {
    try {
      args.onStatus?.(`Calling ${label(attempt.provider)}`);
      const file = await generateVideo({
        provider: attempt.provider,
        modelId: attempt.modelId,
        key: args.keys.get(attempt.provider) || "",
        prompt: args.prompt,
        seconds: args.seconds,
        ratio: args.ratio,
        quality: args.quality,
        fetchImpl,
        signal: args.signal,
      });
      const mime = sniffVideo(file.bytes) || file.mime;
      if (!sniffVideo(file.bytes) && !mime.startsWith("video/")) {
        throw new ProviderError("The provider returned a file that is not a video.", 502, attempt.provider, true);
      }
      return { ...file, mime, provider: attempt.provider, modelId: attempt.modelId };
    } catch (error) {
      failures.push(`${label(attempt.provider)}: ${redact(error instanceof Error ? error.message : "video failed")}`);
    }
  }
  const needed = "Add an NVIDIA NIM key for Cosmos, a Gemini key with Veo, or a Hugging Face token.";
  throw new ProviderError(failures.length ? `${failures.join(" ")} ${needed}` : `Video generation failed. ${needed}`, 502, "video", true);
}

function label(provider: string) {
  if (provider === "pollinations") return "Pollinations";
  return PROVIDERS[provider as ProviderId]?.label || provider;
}
