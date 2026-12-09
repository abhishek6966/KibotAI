export type EditIntent = "remove-background" | "upscale" | "outpaint" | "remove-object" | "inpaint" | "edit" | "generate";

const RULES: [RegExp, EditIntent][] = [
  [/remove (the )?background|cut ?out|transparent/i, "remove-background"],
  [/upscale|make (it )?larger|higher res|4k/i, "upscale"],
  [/outpaint|expand|extend the (canvas|frame)|wider scene/i, "outpaint"],
  [/remove the|erase the|delete the object|take out/i, "remove-object"],
  [/inpaint|mask|fill the (marked|selected)/i, "inpaint"],
  [/edit|change|replace|recolor|make .* (blue|red|warmer)/i, "edit"],
];

export function parseImageIntentRegex(text: string): { intent: EditIntent; detail: string } {
  for (const [pattern, intent] of RULES) {
    if (pattern.test(text)) return { intent, detail: text.trim() };
  }
  return { intent: text.trim() ? "generate" : "generate", detail: text.trim() };
}

export async function parseImageIntent(text: string, complete?: (prompt: string) => Promise<string>) {
  if (!complete) return parseImageIntentRegex(text);
  try {
    const raw = await complete(`Classify this image request as one of: remove-background, upscale, outpaint, remove-object, inpaint, edit, generate. Reply with JSON {"intent":"...","detail":"..."}.\n${text}`);
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return parseImageIntentRegex(text);
    const parsed = JSON.parse(match[0]) as { intent?: string; detail?: string };
    const allowed: EditIntent[] = ["remove-background", "upscale", "outpaint", "remove-object", "inpaint", "edit", "generate"];
    if (!parsed.intent || !allowed.includes(parsed.intent as EditIntent)) return parseImageIntentRegex(text);
    return { intent: parsed.intent as EditIntent, detail: parsed.detail || text };
  } catch {
    return parseImageIntentRegex(text);
  }
}
