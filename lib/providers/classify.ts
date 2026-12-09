import type { Capability, ClassifiedModel, ProviderId, RawModel } from "@/lib/providers/types";

function has(id: string, pattern: RegExp) {
  return pattern.test(id);
}

export function classifyModel(provider: ProviderId, raw: RawModel): ClassifiedModel {
  const id = raw.id.toLowerCase();
  const hint = (raw.typeHint ?? "").toLowerCase();
  const capabilities = new Set<Capability>();

  if (has(id, /embed/) || hint.includes("embedding")) capabilities.add("embeddings");
  if (has(id, /whisper|transcribe|speech-to-text|\bstt\b/) || hint === "stt") capabilities.add("stt");
  if (
    (has(id, /\btts\b|text-to-speech|speech|aura-|eleven/) && !has(id, /whisper/)) ||
    hint === "tts" ||
    hint === "audio"
  ) {
    capabilities.add("tts");
  }

  const image =
    provider !== "groq" &&
    (has(id, /dall-e|gpt-image|imagen|flux|stable-diffusion|sdxl|sd3|recraft|ideogram|kolors|playground|grok-.*image|image-preview|flash-image|gemini-.*image|seedream|qwen-image/) ||
      hint === "image" ||
      hint.includes("text-to-image") ||
      hint.includes("image-generation"));
  if (image) capabilities.add("image");

  const video =
    has(id, /\bveo[\d.-]|sora|kling|runway|luma-dream|dream-machine|cogvideo|hunyuan-video|minimax-video|wan2|wan-2|wan2\.|gen-3|ray-flash|ltx-video|ltx-2|mochi|cosmos3|cosmos-/) ||
    hint === "video" ||
    hint.includes("text-to-video");
  if (video) capabilities.add("video");

  if (has(id, /\bo1|\bo3|\bo4|reason|thinking|-r1\b|qwq|magistral|deepseek-reasoner/)) capabilities.add("reasoning");
  if (has(id, /code|codestral|codex|starcoder|devstral|codestral/)) capabilities.add("code");
  if (
    has(id, /vision|gpt-4o|gpt-4\.1|gpt-5|claude|gemini|grok-2|grok-3|grok-4|pixtral|llava|qwen.*vl|sonar|llama-3\.2.*vision|llama-4/) &&
    !image &&
    !video
  ) {
    capabilities.add("vision");
  }

  const specialty = capabilities.has("embeddings") || capabilities.has("tts") || capabilities.has("stt") || capabilities.has("image") || capabilities.has("video");
  if (!specialty || hint === "chat" || hint === "language" || hint === "llm") capabilities.add("chat");
  if (!specialty && capabilities.size === 0) capabilities.add("chat");
  if (capabilities.has("reasoning") || capabilities.has("code") || capabilities.has("vision")) capabilities.add("chat");

  let speed: ClassifiedModel["speed"] = "medium";
  let cost: ClassifiedModel["cost"] = "medium";
  if (has(id, /mini|nano|flash|haiku|instant|8b|3b|1b|small|lite|turbo/)) {
    speed = "fast";
    cost = "low";
  }
  if (has(id, /opus|pro|ultra|large|405b|70b|grok-4|gpt-5(?!.*mini)|sonnet/)) {
    speed = has(id, /haiku|mini|flash/) ? speed : "slow";
    cost = "high";
  }
  if (has(id, /sonnet|gpt-4o|grok-3|gemini-2\.5-pro|mistral-large/)) {
    speed = "medium";
    cost = "high";
  }

  const displayName = raw.name?.trim() || raw.id;

  return {
    provider,
    modelId: raw.id,
    displayName,
    capabilities: [...capabilities],
    speed,
    cost,
    context: raw.context,
  };
}

export function modelRef(model: { provider: string; modelId: string }) {
  return `${model.provider}:${model.modelId}`;
}

export function parseModelRef(ref: string): { provider: ProviderId; modelId: string } | null {
  const index = ref.indexOf(":");
  if (index <= 0) return null;
  return { provider: ref.slice(0, index) as ProviderId, modelId: ref.slice(index + 1) };
}
