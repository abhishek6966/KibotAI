export type MemoryDraft = {
  content: string;
  kind: "fact" | "decision" | "preference";
  scope: "agent" | "team";
};

const PREFER = /\b(?:i|we)\s+(?:prefer|like|want|always|never)\b[^.]{0,140}\./gi;
const DECIDE = /\b(?:decided|decision|we will|agreed to)\b[^.]{0,160}\./gi;
const FACT = /\b(?:remember that|note that|the user|their name is)\b[^.]{0,160}\./gi;

export function extractMemories(text: string, scope: "agent" | "team" = "agent"): MemoryDraft[] {
  const found: MemoryDraft[] = [];
  const take = (pattern: RegExp, kind: MemoryDraft["kind"]) => {
    for (const match of text.matchAll(pattern)) {
      const content = match[0].replace(/\s+/g, " ").trim();
      if (content.length > 12) found.push({ content, kind, scope });
    }
  };
  take(PREFER, "preference");
  take(DECIDE, "decision");
  take(FACT, "fact");
  return dedupeMemories(found);
}

export function tokensOf(text: string) {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 2);
}

export function tfidfScores(query: string, docs: { id: string; text: string }[]) {
  const q = tokensOf(query);
  const df = new Map<string, number>();
  const parsed = docs.map((doc) => {
    const words = tokensOf(doc.text);
    const tf = new Map<string, number>();
    for (const word of words) tf.set(word, (tf.get(word) ?? 0) + 1);
    for (const word of new Set(words)) df.set(word, (df.get(word) ?? 0) + 1);
    return { id: doc.id, tf, len: words.length || 1 };
  });
  return parsed.map((doc) => {
    let score = 0;
    for (const word of q) {
      const freq = doc.tf.get(word) ?? 0;
      if (!freq) continue;
      const idf = Math.log((docs.length + 1) / ((df.get(word) ?? 0) + 1)) + 1;
      score += (freq / doc.len) * idf;
    }
    return { id: doc.id, score };
  }).sort((a, b) => b.score - a.score);
}

function shingles(text: string) {
  const words = tokensOf(text);
  const out: string[] = [];
  for (let i = 0; i < words.length - 1; i += 1) out.push(`${words[i]} ${words[i + 1]}`);
  if (!out.length && words[0]) out.push(words[0]);
  return out;
}

function hash(value: string) {
  let n = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    n ^= value.charCodeAt(i);
    n = Math.imul(n, 16777619);
  }
  return n >>> 0;
}

export function minhash(text: string, size = 8) {
  const parts = shingles(text);
  const sig: number[] = [];
  for (let i = 0; i < size; i += 1) {
    let best = 0xffffffff;
    for (const part of parts) best = Math.min(best, hash(`${i}:${part}`));
    sig.push(parts.length ? best : 0);
  }
  return sig;
}

export function sameMemory(a: string, b: string) {
  const left = minhash(a);
  const right = minhash(b);
  const shared = left.filter((value, index) => value === right[index]).length;
  return shared / left.length >= 0.6 || a.toLowerCase() === b.toLowerCase();
}

export function dedupeMemories(items: MemoryDraft[]) {
  const kept: MemoryDraft[] = [];
  for (const item of items) {
    if (kept.some((have) => sameMemory(have.content, item.content))) continue;
    kept.push(item);
  }
  return kept;
}

export function recallScoped(items: { id: string; text: string; scope: "agent" | "team"; agentId: string }[], query: string, agentId: string) {
  const visible = items.filter((item) => item.scope === "team" || item.agentId === agentId);
  return tfidfScores(query, visible.map((item) => ({ id: item.id, text: item.text }))).filter((row) => row.score > 0);
}

/** Local stand-in when no embedding provider is configured. */
export function localVector(text: string, size = 32) {
  const vector = Array.from({ length: size }, () => 0);
  for (const token of tokensOf(text)) {
    vector[hash(token) % size] += 1;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / norm);
}
