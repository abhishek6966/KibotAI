import type { ProviderId } from "@/lib/providers/types";
import { EXTRA_PROVIDERS } from "@/lib/providers/extras";
import type { ProviderSpec } from "@/lib/providers/spec";

export type { ProviderKind, ProviderSpec, ProviderAuth, ProviderForm } from "@/lib/providers/spec";

export const PROVIDERS: Record<ProviderId, ProviderSpec> = {
  openai: {
    id: "openai",
    label: "OpenAI",
    kind: "openai",
    base: "https://api.openai.com/v1",
    modelsUrl: () => "https://api.openai.com/v1/models",
    auth: "bearer",
    keyPage: "https://platform.openai.com/api-keys",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    kind: "anthropic",
    base: "https://api.anthropic.com/v1",
    modelsUrl: () => "https://api.anthropic.com/v1/models",
    auth: "x-api-key",
    extraHeaders: { "anthropic-version": "2023-06-01" },
    keyPage: "https://console.anthropic.com/settings/keys",
  },
  google: {
    id: "google",
    label: "Google Gemini",
    kind: "gemini",
    modelsUrl: (key) => `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`,
    auth: "query",
    keyPage: "https://aistudio.google.com/apikey",
    fallbackModels: [
      { id: "gemini-2.5-flash-image", name: "Gemini 2.5 Flash Image", typeHint: "image" },
      { id: "gemini-2.0-flash-preview-image-generation", name: "Gemini 2.0 Flash Preview Image Generation", typeHint: "image" },
      { id: "veo-3.0-generate-preview", name: "Veo 3", typeHint: "video" },
      { id: "veo-2.0-generate-001", name: "Veo 2", typeHint: "video" },
    ],
  },
  groq: {
    id: "groq",
    label: "Groq",
    kind: "openai",
    base: "https://api.groq.com/openai/v1",
    modelsUrl: () => "https://api.groq.com/openai/v1/models",
    auth: "bearer",
    keyPage: "https://console.groq.com/keys",
  },
  xai: {
    id: "xai",
    label: "xAI",
    kind: "openai",
    base: "https://api.x.ai/v1",
    modelsUrl: () => "https://api.x.ai/v1/models",
    auth: "bearer",
    keyPage: "https://console.x.ai/",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai",
    base: "https://openrouter.ai/api/v1",
    modelsUrl: () => "https://openrouter.ai/api/v1/models",
    auth: "bearer",
    extraHeaders: { "HTTP-Referer": "http://localhost:47231", "X-Title": "KibotAI" },
    keyPage: "https://openrouter.ai/keys",
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    kind: "openai",
    base: "https://api.deepseek.com",
    modelsUrl: () => "https://api.deepseek.com/models",
    auth: "bearer",
    keyPage: "https://platform.deepseek.com/api_keys",
  },
  mistral: {
    id: "mistral",
    label: "Mistral",
    kind: "openai",
    base: "https://api.mistral.ai/v1",
    modelsUrl: () => "https://api.mistral.ai/v1/models",
    auth: "bearer",
    keyPage: "https://console.mistral.ai/api-keys",
  },
  perplexity: {
    id: "perplexity",
    label: "Perplexity",
    kind: "openai",
    base: "https://api.perplexity.ai",
    modelsUrl: () => "https://api.perplexity.ai/models",
    auth: "bearer",
    keyPage: "https://www.perplexity.ai/settings/api",
  },
  together: {
    id: "together",
    label: "Together",
    kind: "openai",
    base: "https://api.together.xyz/v1",
    modelsUrl: () => "https://api.together.xyz/v1/models",
    auth: "bearer",
    keyPage: "https://api.together.xyz/settings/api-keys",
  },
  fal: {
    id: "fal",
    label: "Fal",
    kind: "fal",
    modelsUrl: () => "https://api.fal.ai/v1/models?limit=60",
    auth: "key",
    keyPage: "https://fal.ai/dashboard/keys",
  },
  replicate: {
    id: "replicate",
    label: "Replicate",
    kind: "replicate",
    modelsUrl: () => "https://api.replicate.com/v1/models",
    auth: "token",
    keyPage: "https://replicate.com/account/api-tokens",
  },
  ...EXTRA_PROVIDERS,
};

export function authHeaders(spec: ProviderSpec, key: string): Record<string, string> {
  const headers: Record<string, string> = { ...(spec.extraHeaders ?? {}) };
  if (spec.auth === "none") return headers;
  if (spec.auth === "bearer") headers.Authorization = `Bearer ${key}`;
  if (spec.auth === "token") headers.Authorization = `Bearer ${key}`;
  if (spec.auth === "x-api-key") headers["x-api-key"] = key;
  if (spec.auth === "key") headers.Authorization = `Key ${key}`;
  if (spec.auth === "header" && spec.headerName) headers[spec.headerName] = (spec.headerValue ?? "{key}").replaceAll("{key}", key);
  return headers;
}

export const AMBIGUOUS_SK_PROBES: ProviderId[] = ["openai", "deepseek", "together", "mistral", "groq"];
export const AMBIGUOUS_OTHER_PROBES: ProviderId[] = ["mistral", "together", "fal", "perplexity", "replicate"];

/** OpenRouter's model list is public, so a 200 there does not prove the key. */
export const OPENROUTER_KEY_URL = "https://openrouter.ai/api/v1/key";
export const REPLICATE_ACCOUNT_URL = "https://api.replicate.com/v1/account";
export const PERPLEXITY_PROBE_URL = "https://api.perplexity.ai/chat/completions";
