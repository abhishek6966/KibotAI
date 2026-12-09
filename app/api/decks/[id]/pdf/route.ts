import { prisma } from "@/lib/db";
import { deckToPdf } from "@/lib/slides/pdf-deck";
import { apiUser, unauthorized } from "@/lib/server/http";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { restoreDesignedDeck } from "@/lib/slides/engine/sanitize";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
  if (!deck) return new Response("Not found", { status: 404 });
  const fallback = designDeckLocal({ prompt: deck.prompt, tone: deck.tone, theme: deck.theme, count: deck.count });
  const designed = restoreDesignedDeck(deck.outlineJson, fallback);
  const colors = designed.design
    ? { bg: designed.design.bg, ink: designed.design.ink, accent: designed.design.accent, muted: designed.design.muted }
    : undefined;
  const bytes = await deckToPdf({ title: deck.title, slides: designed.slides, theme: deck.theme || designed.theme, colors });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${deck.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf"` },
  });
}
