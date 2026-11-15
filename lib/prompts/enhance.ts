/** Expand a short prompt in place. This does not call a model. */
export function enhancePrompt(text: string) {
  const base = text.trim();
  if (!base || base.includes("\n\nAudience:")) return base;
  return `${base}\n\nAudience: the person who has to use this.\nFormat: the clearest shape for the job.\nConstraint: stay concrete, and short enough to act on.`;
}
