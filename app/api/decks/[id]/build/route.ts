import { prisma } from "@/lib/db";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { restoreDesignedDeck } from "@/lib/slides/engine/sanitize";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
    if (!deck) return fail(new Error("Deck not found."), 404);
    const fallback = designDeckLocal({ prompt: deck.prompt, tone: deck.tone, theme: deck.theme, count: deck.count });
    const designed = restoreDesignedDeck(deck.outlineJson, fallback);
    await prisma.deck.update({ where: { id }, data: { status: "building" } });
    return sseStream(async (send) => {
      send({ type: "start", count: designed.slides.length });
      for (let index = 0; index < designed.slides.length; index += 1) {
        send({ type: "slide", index, status: "notes", title: designed.slides[index].title });
        designed.slides[index].notes ||= `Present the takeaway: ${designed.slides[index].title}. Support it with evidence and call out any open questions.`;
        await new Promise((resolve) => setTimeout(resolve, 280));
        send({ type: "slide", index, status: "done", title: designed.slides[index].title });
      }
      send({ type: "exporting" });
      await prisma.deck.update({ where: { id }, data: { outlineJson: JSON.stringify(designed), count: designed.slides.length, status: "ready", activityAt: new Date() } });
      send({ type: "ready", id });
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
