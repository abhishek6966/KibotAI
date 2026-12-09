export type EditPlan =
  | { kind: "local"; op: "warmth" | "brightness" | "contrast" | "crop" | "text" | "flip" | "resize"; text?: string }
  | { kind: "generative"; op: "background" | "inpaint" | "replace" | "outpaint" | "style" | "upscale" | "remove" };

const GENERATIVE = /\b(remove the background|background|inpaint|replace|outpaint|expand|style|upscale|remove the|erase the|change shirt|make it a)\b/i;

export function classifyEdit(instruction: string): EditPlan {
  const text = instruction.trim();
  const lower = text.toLowerCase();
  if (/warmer|warmth|temperature/.test(lower)) return { kind: "local", op: "warmth" };
  if (/brighter|brightness/.test(lower)) return { kind: "local", op: "brightness" };
  if (/contrast/.test(lower)) return { kind: "local", op: "contrast" };
  if (/\bcrop\b/.test(lower)) return { kind: "local", op: "crop" };
  if (/\bflip\b/.test(lower)) return { kind: "local", op: "flip" };
  if (/add text|put text|text\s+["']?hello/.test(lower)) {
    const quoted = text.match(/text\s+["']?([^"']+)["']?/i);
    return { kind: "local", op: "text", text: quoted?.[1]?.trim() || "Hello" };
  }
  if (/\b(remove the background|background removal)\b/i.test(text)) return { kind: "generative", op: "background" };
  if (/\bupscale\b/i.test(text)) return { kind: "generative", op: "upscale" };
  if (/\boutpaint|expand\b/i.test(text)) return { kind: "generative", op: "outpaint" };
  if (/\bstyle\b/i.test(text)) return { kind: "generative", op: "style" };
  if (/\breplace|change shirt|inpaint\b/i.test(text)) return { kind: "generative", op: "replace" };
  if (/\benhance|relight|colorize|variations\b/i.test(text)) return { kind: "generative", op: "style" };
  if (GENERATIVE.test(text) || /\bremove\b/i.test(text)) return { kind: "generative", op: "remove" };
  return { kind: "local", op: "brightness" };
}

export function shouldSendMask(hasInk: boolean, plan: EditPlan) {
  return hasInk && plan.kind === "generative";
}
