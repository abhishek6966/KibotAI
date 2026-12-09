import type { Turn } from "@/lib/memory/text";

export type FoldBlock = {
  id: string;
  tier: number;
  from: number;
  to: number;
  text: string;
  active: boolean;
};

export type FoldState = {
  blocks: FoldBlock[];
  foldedUntil: number;
};

export const EMPTY_FOLD: FoldState = { blocks: [], foldedUntil: 0 };

const HEAD = 1;
const TAIL = 8;
const CHUNK = 6;
const MAX_DIGEST_CHARS = 6000;

const STOP_WORDS = new Set([
  "about", "after", "again", "and", "are", "can", "could", "did", "does", "for", "from",
  "have", "how", "into", "its", "just", "more", "most", "not", "our", "please", "should",
  "some", "that", "the", "their", "then", "there", "these", "this", "those", "was", "were",
  "what", "when", "where", "which", "who", "why", "will", "with", "would", "you", "your",
]);

export function parseFold(raw: string | null | undefined): FoldState {
  if (!raw) return EMPTY_FOLD;
  try {
    const parsed = JSON.parse(raw) as FoldState;
    if (parsed && Array.isArray(parsed.blocks) && typeof parsed.foldedUntil === "number") return parsed;
  } catch {
    /* older plain-text summaries */
  }
  return {
    blocks: [{ id: "legacy", tier: 1, from: 0, to: 0, text: raw.slice(0, 1500), active: true }],
    foldedUntil: 0,
  };
}

export function serializeFold(state: FoldState) {
  return JSON.stringify(state);
}

function tokens(text: string) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((word) => !STOP_WORDS.has(word)).slice(0, 80));
}

function overlap(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / Math.min(a.size, b.size);
}

function distill(turns: Turn[], from: number, to: number) {
  return turns
    .slice(from, to)
    .map((turn) => `${turn.role}: ${turn.content.replace(/\s+/g, " ").trim().slice(0, 140)}`)
    .join(" | ");
}

function rollupText(group: FoldBlock[]) {
  const excerpts = group.flatMap((block) => {
    const turns = block.text.split(" | ");
    const userTurn = turns.find((turn) => turn.startsWith("user:"));
    const assistantTurn = turns.filter((turn) => turn.startsWith("assistant:")).at(-1);
    return [userTurn, assistantTurn].filter((turn): turn is string => Boolean(turn));
  });
  return excerpts.join(" | ").slice(0, 900);
}

/**
 * Incremental fold. Original turns are never deleted.
 * Only the consumed middle is distilled, in fixed ranges, and only the new range since the last fold.
 * Active blocks roll up recursively while the original conversation remains in message storage.
 */
export function advanceFold(turns: Turn[], state: FoldState): FoldState {
  const next: FoldState = {
    foldedUntil: state.foldedUntil,
    blocks: state.blocks.filter((block) => block.active).map((block) => ({ ...block })),
  };
  const limit = Math.max(HEAD, turns.length - TAIL);
  while (limit - next.foldedUntil >= CHUNK) {
    const from = Math.max(next.foldedUntil, HEAD);
    const to = from + CHUNK;
    if (to > limit) break;
    next.blocks.push({ id: `t1-${from}-${to}`, tier: 1, from, to, text: distill(turns, from, to), active: true });
    next.foldedUntil = to;
  }
  for (let tier = 1; tier <= Math.max(1, ...next.blocks.map((block) => block.tier)); tier += 1) {
    while (next.blocks.filter((block) => block.tier === tier).length >= 4) {
      const group = next.blocks.filter((block) => block.tier === tier).sort((a, b) => a.from - b.from).slice(0, 4);
      const ids = new Set(group.map((block) => block.id));
      next.blocks = next.blocks.filter((block) => !ids.has(block.id));
      next.blocks.push({
        id: `t${tier + 1}-${group[0].from}-${group[group.length - 1].to}`,
        tier: tier + 1,
        from: group[0].from,
        to: group[group.length - 1].to,
        text: rollupText(group),
        active: true,
      });
    }
  }
  return next;
}

export function renderFold(turns: Turn[], state: FoldState, prompt: string) {
  const active = state.blocks.filter((block) => block.active && block.text);
  const digest = active.map((block) => `[${block.from + 1}-${block.to}] ${block.text}`).join("\n").slice(-MAX_DIGEST_CHARS);
  const query = tokens(prompt);
  const recentStart = Math.min(turns.length, Math.max(state.foldedUntil, turns.length - TAIL));
  const candidates = turns
    .map((turn, index) => ({ turn, index, score: overlap(query, tokens(turn.content)) }))
    .filter(({ index, score }) => index >= HEAD && index < recentStart && score >= 0.3)
    .sort((a, b) => b.score - a.score || b.index - a.index);
  const restored: Turn[] = [];
  const restoredIndexes = new Set<number>();
  for (const candidate of candidates) {
    const start = candidate.turn.role === "assistant" ? Math.max(HEAD, candidate.index - 1) : candidate.index;
    for (let index = start; index < Math.min(recentStart, start + 2); index += 1) {
      if (restoredIndexes.has(index)) continue;
      restoredIndexes.add(index);
      const turn = turns[index];
      if (turn) restored.push({ ...turn, content: compactContent(turn.content, 900) });
      if (restored.length >= 4) break;
    }
    if (restored.length >= 4) break;
  }
  const recent = turns.slice(recentStart).map((turn, index, all) =>
    index === all.length - 1 ? turn : { ...turn, content: compactContent(turn.content, 1000) },
  );
  const head = state.foldedUntil > HEAD ? turns.slice(0, HEAD).map((turn) => ({ ...turn, content: compactContent(turn.content, 500) })) : [];
  return { digest, head, restored, recent };
}

function compactContent(content: string, limit: number) {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= limit) return normalized;
  const tailLength = Math.floor(limit / 5);
  return `${normalized.slice(0, limit - tailLength - 20)} … ${normalized.slice(-tailLength)}`;
}
