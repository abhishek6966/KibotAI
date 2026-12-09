export type ImageIntent = "photo" | "illustration" | "text" | "logo";

export type ImageRoute = {
  provider: string;
  modelId: string;
  reason: string;
};

export const ASPECTS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9", "4:5", "5:4"] as const;

export const STYLE_PRESETS = [
  { id: "photo", label: "Photograph", suffix: "natural light, sharp subject, no text" },
  { id: "illustration", label: "Illustration", suffix: "cohesive illustration, clean shapes, no text" },
  { id: "poster", label: "Poster", suffix: "bold poster composition, limited palette" },
  { id: "logo", label: "Logo", suffix: "flat vector mark on a plain background, no mockup" },
  { id: "product", label: "Product", suffix: "studio product photo, soft shadow, plain backdrop" },
] as const;

const ROUTES: Record<ImageIntent, ImageRoute[]> = {
  photo: [
    { provider: "bfl", modelId: "flux-pro-1.1", reason: "Flux for photographic detail" },
    { provider: "fal", modelId: "fal-ai/flux/dev", reason: "Flux on fal" },
    { provider: "replicate", modelId: "black-forest-labs/flux-schnell", reason: "Flux on Replicate" },
    { provider: "openai", modelId: "gpt-image-1", reason: "OpenAI image" },
    { provider: "xai", modelId: "grok-2-image", reason: "xAI image" },
  ],
  illustration: [
    { provider: "fal", modelId: "fal-ai/flux/dev", reason: "Flux illustration" },
    { provider: "recraft", modelId: "recraftv3", reason: "Recraft illustration" },
    { provider: "stability", modelId: "sd3", reason: "Stability illustration" },
    { provider: "google", modelId: "gemini-2.5-flash-image", reason: "Gemini image" },
  ],
  text: [
    { provider: "ideogram", modelId: "V_2", reason: "Ideogram keeps lettering" },
    { provider: "openai", modelId: "gpt-image-1", reason: "OpenAI text in image" },
    { provider: "recraft", modelId: "recraftv3", reason: "Recraft lettering" },
  ],
  logo: [
    { provider: "recraft", modelId: "recraftv3", reason: "Recraft vector-style marks" },
    { provider: "ideogram", modelId: "V_2", reason: "Ideogram mark" },
    { provider: "bfl", modelId: "flux-pro-1.1", reason: "Flux mark" },
  ],
};

export function classifyImagePrompt(prompt: string): ImageIntent {
  const text = prompt.toLowerCase();
  if (/\blogo\b|\bicon\b|\bvector\b|\bwordmark\b|\bbrand mark\b/.test(text)) return "logo";
  if (/\btext\b|\bposter\b|\bheadline\b|\blettering\b|\bwords?\b|\bcaption\b/.test(text)) return "text";
  if (/\billustration\b|\bdrawing\b|\bpainting\b|\bflat\b|\bstorybook\b|\bicon set\b/.test(text)) return "illustration";
  return "photo";
}

export function routeImageModel(prompt: string, available: { provider: string; modelId?: string }[], override?: { provider?: string; modelId?: string }): ImageRoute {
  if (override?.provider) {
    const hit = available.find((item) => item.provider === override.provider);
    return {
      provider: override.provider,
      modelId: override.modelId || hit?.modelId || ROUTES[classifyImagePrompt(prompt)][0].modelId,
      reason: "Chosen in the studio",
    };
  }
  const kind = classifyImagePrompt(prompt);
  const match = ROUTES[kind].find((route) => available.some((item) => item.provider === route.provider));
  if (match) return match;
  const first = available[0];
  return first
    ? { provider: first.provider, modelId: first.modelId || ROUTES.photo[0].modelId, reason: "First connected image provider" }
    : { provider: "openai", modelId: "gpt-image-1", reason: "No image provider is connected" };
}

export function parseAspect(value: string | undefined) {
  const raw = (value || "1:1").trim();
  const named = (ASPECTS as readonly string[]).includes(raw) ? raw : "";
  const custom = raw.match(/^(\d{1,2}):(\d{1,2})$/);
  const ratio = named || (custom ? `${Number(custom[1])}:${Number(custom[2])}` : "1:1");
  const [w, h] = ratio.split(":").map(Number);
  const width = w >= h ? 1024 : Math.round(1024 * (w / h));
  const height = h >= w ? 1024 : Math.round(1024 * (h / w));
  return { ratio, width, height };
}

export function applyStyle(prompt: string, styleId?: string) {
  const preset = STYLE_PRESETS.find((item) => item.id === styleId);
  if (!preset) return prompt.trim();
  return `${prompt.trim()}. ${preset.suffix}`.slice(0, 4000);
}

export function enhanceImagePrompt(prompt: string) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  const kind = classifyImagePrompt(clean);
  const lead = kind === "logo"
    ? "A simple, original mark, vector-like, plain background"
    : kind === "text"
      ? "A designed frame with the requested lettering rendered clearly"
      : kind === "illustration"
        ? "A finished illustration with a consistent style"
        : "Photoreal photograph, sharp subject, natural light, high detail, 35mm";
  return `${lead}: ${clean}. One subject, a deliberate background, no watermark, no logo, no text overlay.`.slice(0, 4000);
}

export type ProviderCaps = { seed: boolean; negative: boolean; reference: boolean; edit: boolean; variations: number };

export function imageCapabilities(provider: string): ProviderCaps {
  if (provider === "bfl" || provider === "fal" || provider === "replicate" || provider === "stability") {
    return { seed: true, negative: true, reference: true, edit: true, variations: 4 };
  }
  if (provider === "ideogram" || provider === "recraft") return { seed: true, negative: false, reference: provider === "ideogram", edit: true, variations: 4 };
  if (provider === "openai" || provider === "xai") return { seed: false, negative: false, reference: provider === "openai", edit: true, variations: 4 };
  if (provider === "google") return { seed: false, negative: false, reference: true, edit: true, variations: 1 };
  return { seed: false, negative: false, reference: false, edit: false, variations: 1 };
}

/** Local stand-in for a vision score. A connected vision model can replace the judge. */
export function scoreImagePrompt(prompt: string, note: string) {
  const wanted = new Set(prompt.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3));
  const have = note.toLowerCase();
  let hits = 0;
  for (const word of wanted) if (have.includes(word)) hits += 1;
  const adherence = wanted.size ? hits / wanted.size : 1;
  const artifacts = /watermark|extra finger|garbled|cropped head/i.test(note) ? 0.4 : 0;
  return { adherence, artifacts, ok: adherence >= 0.34 && artifacts === 0 };
}
