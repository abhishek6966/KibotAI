import { PROVIDERS } from "@/lib/providers/catalog";
import type { ProviderId } from "@/lib/providers/types";

export type PrefixGuess = ProviderId | "ambiguous";

const PREFIXES: { prefix: string; id: ProviderId }[] = [
  { prefix: "sk-ant-", id: "anthropic" },
  { prefix: "sk-or-", id: "openrouter" },
  { prefix: "sk-proj-", id: "openai" },
  { prefix: "gsk_", id: "groq" },
  { prefix: "xai-", id: "xai" },
  { prefix: "AIza", id: "google" },
  { prefix: "AQ.", id: "google" },
  { prefix: "pplx-", id: "perplexity" },
  { prefix: "r8_", id: "replicate" },
  { prefix: "fal-", id: "fal" },
  { prefix: "hf_", id: "huggingface" },
  { prefix: "nvapi-", id: "nvidia" },
  { prefix: "csk-", id: "cerebras" },
  { prefix: "fw_", id: "fireworks" },
  { prefix: "AKIA", id: "bedrock" },
];

/**
 * Identify a provider from the key shape alone.
 * `ambiguous` means the person should pick a provider. Do not probe a short list in secret.
 */
export function detectPrefix(raw: string): PrefixGuess {
  const key = raw.trim();
  if (!key) return "ambiguous";
  if (key.startsWith("{")) {
    try {
      const parsed = JSON.parse(key) as { type?: string; client_email?: string };
      if (parsed.type === "service_account" && parsed.client_email) return "vertex";
    } catch {
      return "ambiguous";
    }
  }
  if (/^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?/i.test(key)) return "ollama";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:/i.test(key)) return "fal";
  const match = PREFIXES.find((item) => key.startsWith(item.prefix));
  return match?.id ?? "ambiguous";
}

export function looksLikeSkKey(raw: string) {
  return raw.trim().startsWith("sk-");
}

export type ProviderChoice = { id: ProviderId; label: string; keyPage: string };

/** Every provider the picker can offer, with a logo id and a key page. */
export function providerChoices(): ProviderChoice[] {
  return (Object.keys(PROVIDERS) as ProviderId[]).map((id) => ({
    id,
    label: PROVIDERS[id].label,
    keyPage: PROVIDERS[id].keyPage || "",
  }));
}

/** `sk-` can belong to several providers. Everything else ambiguous still gets the full picker. */
export function ambiguousChoices(raw: string): ProviderChoice[] {
  const all = providerChoices();
  if (!looksLikeSkKey(raw)) return all;
  const likely = new Set<ProviderId>(["openai", "stability", "deepseek", "together", "mistral", "groq", "perplexity"]);
  return [...all.filter((item) => likely.has(item.id)), ...all.filter((item) => !likely.has(item.id))];
}

export function detectionLabel(raw: string) {
  const guess = detectPrefix(raw);
  if (!raw.trim()) return "Paste a key. KibotAI names the provider before it is saved.";
  if (guess === "ambiguous") return "This key matches more than one provider. Choose one below.";
  return `Looks like ${PROVIDERS[guess].label}.`;
}
