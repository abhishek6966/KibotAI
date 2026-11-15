export type CatalogRow = { id: string; name: string };

const CHANNEL = /\s*(?:\((?:batch|free|extended|nitro|beta|self-moderated|online|exacto|floor)\)|:(?:batch|free|nitro|extended))\s*$/i;

/** Drop the "Provider: " prefix and channel tags such as (batch) or (free). */
export function cleanModelName(name: string) {
  let text = name.trim();
  const colon = text.match(/^([^:]{1,48}):\s+(.+)$/);
  if (colon && !/^https?$/i.test(colon[1])) text = colon[2].trim();
  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(CHANNEL, "").trim();
  }
  return text.replace(/\s+/g, " ");
}

export function providerFromId(id: string) {
  return id.split("/")[0]?.replace(/^~/, "") || "openrouter";
}

const PLAIN =
  /^(?:claude opus(?: \d+(?:\.\d+)?)?|claude sonnet(?: \d+(?:\.\d+)?)?|gpt-\d+(?:\.\d+)?|gemini \d+(?:\.\d+)?(?: pro| flash(?: lite)?)?|grok[-\s]\d+(?:\.\d+)?|deepseek v\d+(?:\.\d+)?(?: pro| flash)?|mistral large(?: \d+(?:\.\d+)?)?|qwen[\d.]* max(?: prime)?|command a\+?|kimi k\d+(?:\.\d+)?(?: pro)?|glm \d+(?:\.\d+)?(?: prime)?|minimax m\d+(?:\.\d+)?)$/i;

const FAMILY =
  /^(?:claude opus|claude sonnet|gpt-\d|gemini \d|grok[-\s]\d|deepseek|mistral large|llama [34]|qwen|command a|kimi |glm |minimax |flux|seedream|kling|runway|sonar|nova )/i;

function score(name: string, id: string) {
  let value = 0;
  if (FAMILY.test(name)) value += 80;
  if (PLAIN.test(name)) value += 40;
  const versions = [...name.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
  if (FAMILY.test(name) && versions.length) value += Math.min(12, Math.max(...versions));
  if (/\b(preview|experimental|exp|distill|latest|guard|legal)\b/i.test(name)) value -= 30;
  if (/\b(image|codex|vision|omni|turbo|chat)\b/i.test(name)) value -= 8;
  if (/\b(mini|nano|small|tiny|haiku)\b/i.test(name)) value -= 12;
  if (/\b\d{4,}\b/.test(name)) value -= 18;
  if (id.startsWith("~")) value -= 50;
  if (id === "openrouter/auto") value -= 80;
  return value - Math.min(name.length, 90) / 200;
}

/** Fold channel copies into one chip and put recognizable flagships first. Names come only from the rows passed in. */
export function presentModels(rows: CatalogRow[], limit = 120) {
  const grouped = new Map<string, { name: string; provider: string; score: number }>();
  for (const row of rows) {
    if (!row.id || !row.name || /embed|whisper|tts|moderation|rerank/i.test(row.id)) continue;
    const name = cleanModelName(row.name);
    if (!name) continue;
    const next = { name, provider: providerFromId(row.id), score: score(name, row.id) };
    const key = name.toLowerCase();
    const previous = grouped.get(key);
    if (!previous || next.score > previous.score) grouped.set(key, next);
  }
  return [...grouped.values()]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name, provider }) => ({ name, provider }));
}
