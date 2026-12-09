import { parseRepairedDeckJson, sanitizeDesignedDeck } from "@/lib/slides/engine/sanitize";
import type { DesignedDeck } from "@/lib/slides/engine/types";

export function parseDeckAssistantResponse(raw: string, current: DesignedDeck) {
  const parsed = parseRepairedDeckJson(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const response = parsed as Record<string, unknown>;
  if (typeof response.reply !== "string" || !response.reply.trim()) return null;
  const candidate = response.deck;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
  const candidateSlides = (candidate as Record<string, unknown>).slides;
  if (!Array.isArray(candidateSlides) || candidateSlides.length !== current.slides.length) return null;
  const sanitized = sanitizeDesignedDeck(candidate, current);
  if (!sanitized.accepted || sanitized.deck.slides.length !== current.slides.length) return null;
  return { reply: response.reply.trim().slice(0, 1200), deck: sanitized.deck };
}
