export const REACTION_EMOJIS = ["👍", "❤️", "😂", "🎉", "👀", "🔥", "✅", "😮"] as const;

export function firstLine(text: string) {
  const line = text.split(/\r?\n/).map((item) => item.trim()).find(Boolean) ?? "";
  return line.replace(/^#{1,6}\s*/, "").replace(/[*_`]/g, "").slice(0, 88);
}

export function toggleReaction(current: string[], emoji: string) {
  return current.includes(emoji) ? current.filter((item) => item !== emoji) : [...current, emoji];
}

/** The quoted message is focused context. The person's new words stay the question. */
export function focusUserContent(content: string, quoted?: string | null) {
  const excerpt = quoted?.trim();
  if (!excerpt) return content;
  return `The user is replying to this earlier message. Treat the quoted text as the focused context and answer the new message.\n\n"""\n${excerpt.slice(0, 6000)}\n"""\n\n${content}`;
}
