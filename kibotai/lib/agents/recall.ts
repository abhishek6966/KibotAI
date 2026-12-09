export type MemoryLayer = "profile" | "journal" | "shared";

export type RecallItem = {
  layer: MemoryLayer;
  text: string;
  at: string;
  agentId?: string;
};

const RANK: Record<MemoryLayer, number> = { profile: 3, journal: 2, shared: 1 };

function tokens(text: string) {
  return new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 2));
}

/** Profile beats a journal note, which beats a shared fact. Newer notes beat older ones inside a layer. */
export function recall(items: RecallItem[], query: string, agentId: string, limit = 6) {
  const wanted = tokens(query);
  const scored = items
    .map((item) => {
      const words = tokens(item.text);
      let overlap = 0;
      for (const word of wanted) if (words.has(word)) overlap += 1;
      const own = item.layer === "shared" || item.agentId === agentId;
      return { item, overlap, own };
    })
    .filter((row) => row.own && (wanted.size === 0 || row.overlap > 0));
  scored.sort((a, b) => {
    if (b.overlap !== a.overlap) return b.overlap - a.overlap;
    if (RANK[b.item.layer] !== RANK[a.item.layer]) return RANK[b.item.layer] - RANK[a.item.layer];
    return b.item.at.localeCompare(a.item.at);
  });
  return scored.slice(0, limit).map((row) => row.item);
}

/** Keep the newest journal lines and fold the rest into one dated summary. */
export function compactJournal(entries: RecallItem[], keep = 8) {
  const journal = entries.filter((item) => item.layer === "journal").sort((a, b) => b.at.localeCompare(a.at));
  const rest = entries.filter((item) => item.layer !== "journal");
  if (journal.length <= keep) return { items: entries, summary: "" };
  const dropped = journal.slice(keep);
  const summary = `Compacted ${dropped.length} older notes: ${dropped.map((item) => item.text).join(" ").slice(0, 400)}`;
  return { items: [...rest, ...journal.slice(0, keep)], summary };
}
