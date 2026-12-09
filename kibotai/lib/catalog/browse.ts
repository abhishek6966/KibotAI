import { classifyModel } from "@/lib/providers/classify";
import { cleanModelName, providerFromId } from "@/lib/catalog/clean-models";
import openrouterSnapshot from "@/lib/catalog/openrouter-snapshot.json";
import huggingfaceSnapshot from "@/lib/catalog/huggingface-snapshot.json";
import type { Capability } from "@/lib/providers/types";

type SnapshotRow = { id: string; name: string; context: number | null; input?: string[]; output?: string[] };

export type BrowseModel = {
  ref: string;
  name: string;
  provider: string;
  context: number | null;
  capabilities: string[];
  needsKey: boolean;
  source: "openrouter" | "huggingface" | "connected";
};

function capsFor(row: SnapshotRow): Capability[] {
  const classified = classifyModel("openrouter", {
    id: row.id,
    name: row.name,
    context: row.context ?? undefined,
    typeHint: [...(row.input ?? []), ...(row.output ?? [])].join(" "),
  });
  const caps = new Set<Capability>(classified.capabilities);
  if (row.input?.includes("image")) caps.add("vision");
  if (row.output?.includes("image")) caps.add("image");
  if (row.input?.includes("video") || row.output?.includes("video")) caps.add("video");
  if (row.input?.includes("audio") || row.output?.includes("audio")) caps.add("tts");
  if (/embed/i.test(row.id)) caps.add("embeddings");
  if (!caps.size) caps.add("chat");
  return [...caps];
}

function rows(source: "openrouter" | "huggingface", list: SnapshotRow[]): BrowseModel[] {
  return list.flatMap((row) => {
    if (!row.id) return [];
    return [{
      ref: `${source}:${row.id}`,
      name: cleanModelName(row.name || row.id),
      provider: providerFromId(row.id),
      context: row.context,
      capabilities: capsFor(row),
      needsKey: true,
      source,
    }];
  });
}

/** Public catalogs shipped with the app, so the browser works before any key is added. */
export function browseCatalog(): BrowseModel[] {
  return [...rows("openrouter", openrouterSnapshot), ...rows("huggingface", huggingfaceSnapshot)];
}
