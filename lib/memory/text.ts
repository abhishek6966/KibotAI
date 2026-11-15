export type Turn = { role: string; content: string };

export function compactTurns(turns: Turn[], keep = 6) {
  if (turns.length <= keep) return { summary: "", recent: turns, covered: 0 };
  const older = turns.slice(0, turns.length - keep);
  const summary = older
    .map((turn) => `${turn.role}: ${turn.content.replace(/\s+/g, " ").trim().slice(0, 180)}`)
    .join("\n")
    .slice(0, 4000);
  return { summary, recent: turns.slice(-keep), covered: older.length };
}

export function extractFacts(text: string) {
  const found = new Set<string>();
  const patterns = [/my name is\s+[^.!\n]{1,60}/gi, /\bi (?:am|prefer|like|live|work)\b[^.!\n]{2,100}/gi];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const fact = match[0].replace(/\s+/g, " ").trim();
      if (fact.length > 6) found.add(fact);
    }
  }
  return [...found].slice(0, 4);
}

export function localConsensus(prompt: string, columns: { name: string; text: string }[]) {
  const parts = columns.filter((column) => column.text.trim());
  if (!parts.length) return "There is nothing to combine yet.";
  const body = parts.map((part) => `${part.name}: ${part.text.replace(/\s+/g, " ").trim().slice(0, 700)}`).join("\n\n");
  return `Combined answer\n\nQuestion: ${prompt.replace(/\s+/g, " ").trim()}\n\n${body}\n\nThis join keeps each model's words. Add a chat key if you want one model to rewrite them into a single voice.`;
}
