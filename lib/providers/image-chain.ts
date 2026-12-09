import { sniffImage } from "@/lib/providers/image-check";
import {
  GEMINI_IMAGE_MODELS,
  generateImage,
  pollinationsImage,
  type GeneratedFile,
} from "@/lib/providers/images";
import { PROVIDERS } from "@/lib/providers/catalog";
import { ProviderError, type FetchLike, type ProviderId } from "@/lib/providers/types";
import { redact } from "@/lib/redact";

export type ImageAttempt = { provider: ProviderId | "pollinations"; modelId: string };

const KEYED_AFTER_NVIDIA: ProviderId[] = [
  "google",
  "openai",
  "openrouter",
  "xai",
  "fal",
  "replicate",
  "stability",
  "bfl",
  "huggingface",
  "recraft",
  "ideogram",
  "leonardo",
];

export function imageAttemptOrder(input: {
  preferred?: { provider: string; modelId?: string } | null;
  keys: Map<string, string>;
}): ImageAttempt[] {
  const keys = input.keys;
  const out: ImageAttempt[] = [];
  const seen = new Set<string>();
  const add = (provider: string, modelId: string) => {
    if (provider === "groq") return;
    const id = `${provider}:${modelId}`;
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ provider: provider as ImageAttempt["provider"], modelId });
  };

  const preferred = input.preferred;
  if (preferred?.provider && preferred.provider !== "groq" && keys.has(preferred.provider)) {
    add(preferred.provider, preferred.modelId || defaultModel(preferred.provider));
  }
  if (keys.has("nvidia")) add("nvidia", "black-forest-labs/flux.1-dev");
  if (keys.has("google")) {
    for (const modelId of GEMINI_IMAGE_MODELS) add("google", modelId);
  }
  for (const provider of KEYED_AFTER_NVIDIA) {
    if (provider === "google") continue;
    if (keys.has(provider)) add(provider, defaultModel(provider));
  }
  add("pollinations", "flux");
  return out;
}

function defaultModel(provider: string) {
  if (provider === "nvidia") return "black-forest-labs/flux.1-dev";
  if (provider === "google") return GEMINI_IMAGE_MODELS[0];
  if (provider === "openai" || provider === "openrouter") return "gpt-image-1";
  if (provider === "xai") return "grok-2-image";
  if (provider === "fal") return "fal-ai/flux/dev";
  if (provider === "replicate") return "black-forest-labs/flux-schnell";
  if (provider === "stability") return "sd3";
  if (provider === "bfl") return "flux-pro-1.1";
  if (provider === "huggingface") return "black-forest-labs/FLUX.1-schnell";
  if (provider === "recraft") return "recraftv3";
  if (provider === "ideogram") return "V_2";
  if (provider === "leonardo") return "leonardo";
  return "image";
}

export async function generateImageChain(args: {
  prompt: string;
  ratio?: string;
  seed?: number;
  negative?: string;
  preferred?: { provider: string; modelId?: string } | null;
  keys: Map<string, string>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  onStatus?: (message: string) => void;
}): Promise<GeneratedFile & { provider: string; modelId: string }> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const attempts = imageAttemptOrder({ preferred: args.preferred, keys: args.keys });
  const failures: string[] = [];
  for (const attempt of attempts) {
    try {
      args.onStatus?.(`Calling ${label(attempt.provider)}`);
      const file =
        attempt.provider === "pollinations"
          ? await pollinationsImage({ prompt: args.prompt, ratio: args.ratio, signal: args.signal, key: args.keys.get("pollinations") }, fetchImpl)
          : await generateImage({
              provider: attempt.provider,
              modelId: attempt.modelId,
              key: args.keys.get(attempt.provider) || "",
              prompt: args.prompt,
              ratio: args.ratio,
              seed: args.seed,
              negative: args.negative,
              fetchImpl,
              signal: args.signal,
              onStatus: args.onStatus,
            });
      const mime = sniffImage(file.bytes);
      if (!mime) throw new ProviderError("The provider returned a file that is not an image.", 502, attempt.provider, true);
      return { ...file, mime, provider: attempt.provider, modelId: attempt.modelId };
    } catch (error) {
      const message = redact(error instanceof Error ? error.message : "image failed");
      failures.push(`${label(attempt.provider)}: ${message}`);
    }
  }
  throw new ProviderError(failures.length ? failures.join(" ") : "Image generation failed.", 502, "image", true);
}

function label(provider: string) {
  if (provider === "pollinations") return "Pollinations";
  return PROVIDERS[provider as ProviderId]?.label || provider;
}
