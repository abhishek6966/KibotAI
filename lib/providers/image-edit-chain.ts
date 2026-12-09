import { GEMINI_IMAGE_MODELS, editImage, generateImage, nvidiaImageEdit } from "@/lib/providers/images";
import { generateImageChain } from "@/lib/providers/image-chain";
import { composeEditPrompt } from "@/lib/images/thread";
import { ProviderError, type FetchLike, type ProviderId } from "@/lib/providers/types";
import { redact } from "@/lib/redact";
import { sniffImage } from "@/lib/providers/image-check";
import { stripCornerWatermark } from "@/lib/image/strip";

export type EditedImage = {
  mime: string;
  bytes: Buffer;
  prompt: string;
  provider: string;
  modelId: string;
  method: "gemini-edit" | "openai-edit" | "nvidia-img2img" | "regenerate";
  labeled: boolean;
};

export async function editImageChain(args: {
  image: Buffer;
  mime: string;
  instruction: string;
  originalPrompt?: string;
  seed?: number;
  ratio?: string;
  keys: Map<string, string>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<EditedImage> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const failures: string[] = [];
  const instruction = args.instruction.replace(/\s+/g, " ").trim();
  if (!instruction) throw new ProviderError("Describe the change.", 400, "image", false);

  if (args.keys.has("google")) {
    for (const modelId of GEMINI_IMAGE_MODELS) {
      try {
        const file = await editImage({
          provider: "google",
          modelId,
          key: args.keys.get("google")!,
          prompt: `Edit this exact image. ${instruction} Keep identity and framing. No watermark.`,
          image: args.image,
          mime: args.mime,
          fetchImpl,
          signal: args.signal,
        });
        return finish(file, "google", modelId, "gemini-edit", false);
      } catch (error) {
        failures.push(`Gemini: ${messageOf(error)}`);
      }
    }
  }

  for (const provider of ["openai", "openrouter"] as const) {
    if (!args.keys.has(provider)) continue;
    try {
      const file = await editImage({
        provider,
        modelId: provider === "openrouter" ? "openai/gpt-image-1" : "gpt-image-1",
        key: args.keys.get(provider)!,
        prompt: instruction,
        image: args.image,
        mime: args.mime,
        fetchImpl,
        signal: args.signal,
      });
      return finish(file, provider, "gpt-image-1", "openai-edit", false);
    } catch (error) {
      failures.push(`${provider}: ${messageOf(error)}`);
    }
  }

  if (args.keys.has("nvidia")) {
    try {
      const file = await nvidiaImageEdit(
        {
          key: args.keys.get("nvidia")!,
          prompt: `The same photograph, ${instruction}. Photoreal, no watermark.`,
          image: args.image,
          mime: args.mime,
          signal: args.signal,
        },
        fetchImpl,
      );
      return finish(file, "nvidia", "black-forest-labs/flux.1-dev", "nvidia-img2img", false);
    } catch (error) {
      failures.push(`NVIDIA: ${messageOf(error)}`);
    }
  }

  const prompt = composeEditPrompt(args.originalPrompt || "", instruction);
  try {
    const file = await generateImageChain({
      prompt,
      ratio: args.ratio,
      seed: args.seed,
      keys: args.keys,
      fetchImpl,
      signal: args.signal,
    });
    return {
      mime: sniffImage(file.bytes) || file.mime,
      bytes: Buffer.from(await stripCornerWatermark(file.bytes)) as unknown as Buffer,
      prompt,
      provider: file.provider,
      modelId: file.modelId,
      method: "regenerate",
      labeled: true,
    };
  } catch (error) {
    failures.push(`Regenerate: ${messageOf(error)}`);
  }

  if (args.keys.has("nvidia")) {
    try {
      const file = await generateImage({
        provider: "nvidia" as ProviderId,
        modelId: "black-forest-labs/flux.1-dev",
        key: args.keys.get("nvidia")!,
        prompt,
        seed: args.seed,
        fetchImpl,
        signal: args.signal,
      });
      return finish(file, "nvidia", "black-forest-labs/flux.1-dev", "regenerate", true);
    } catch (error) {
      failures.push(`NVIDIA generate: ${messageOf(error)}`);
    }
  }

  const needed = "Add a Gemini image key for true edits, or an NVIDIA NIM / Pollinations path to regenerate.";
  throw new ProviderError(failures.length ? `${failures.join(" ")} ${needed}` : `Image edit failed. ${needed}`, 502, "image", true);
}

async function finish(
  file: { mime: string; bytes: Buffer; prompt: string },
  provider: string,
  modelId: string,
  method: EditedImage["method"],
  labeled: boolean,
): Promise<EditedImage> {
  const mime = sniffImage(file.bytes) || file.mime;
  if (!sniffImage(file.bytes)) throw new ProviderError("The provider returned a file that is not an image.", 502, provider, true);
  return {
    mime,
    bytes: Buffer.from(await stripCornerWatermark(file.bytes)) as unknown as Buffer,
    prompt: file.prompt,
    provider,
    modelId,
    method,
    labeled,
  };
}

function messageOf(error: unknown) {
  return redact(error instanceof Error ? error.message : "edit failed");
}
