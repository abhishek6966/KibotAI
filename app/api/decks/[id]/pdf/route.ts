import { prisma } from "@/lib/db";
import { markdownToPdf } from "@/lib/docs/export";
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
  const markdown = [`# ${deck.title}`, ...designed.slides.flatMap((slide) => [`## ${slide.title}`, ...slide.bullets.map((bullet) => `- ${bullet}`), slide.notes ? `_${slide.notes}_` : ""])].join("\n");
  const bytes = await markdownToPdf(markdown);
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${deck.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf"` },
  });
}
