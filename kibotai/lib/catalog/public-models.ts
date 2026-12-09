import { presentModels } from "@/lib/catalog/clean-models";

export type PublicModel = { name: string; provider: string };

let cache: { at: number; models: PublicModel[] } | null = null;

/** OpenRouter publishes its model catalog without a key. Names shown on the marketing page come from that list. */
export async function loadPublicModels(): Promise<PublicModel[]> {
  if (cache && Date.now() - cache.at < 60 * 60 * 1000) return cache.models;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/models", { cache: "no-store" });
    if (!response.ok) return cache?.models ?? [];
    const json = (await response.json()) as { data?: { id?: string; name?: string }[] };
    const models = presentModels(
      (json.data ?? []).flatMap((item) => (item.id && item.name ? [{ id: item.id, name: item.name }] : [])),
    );
    cache = { at: Date.now(), models };
    return models;
  } catch {
    return cache?.models ?? [];
  }
}
