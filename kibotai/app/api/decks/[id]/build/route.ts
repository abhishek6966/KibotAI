import { prisma } from "@/lib/db";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { restoreDesignedDeck } from "@/lib/slides/engine/sanitize";
import { parseContentPlan } from "@/lib/slides/content-plan";
import { designFromApprovedPlan } from "@/lib/slides/design-from-plan";
import { artworkSvg } from "@/lib/slides/artwork";
import { generateImageChain } from "@/lib/providers/image-chain";
import { extForMime, loadKeys, recordUsage, saveMedia } from "@/lib/server/store";
import { uid } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
    if (!deck) return fail(new Error("Deck not found."), 404);
    const plan = deck.planJson ? parseContentPlan(JSON.parse(deck.planJson)) : null;
    if (!plan) {
      const fallback = designDeckLocal({ prompt: deck.prompt, tone: deck.tone, theme: deck.theme, count: deck.count });
      const designed = restoreDesignedDeck(deck.outlineJson, fallback);
      await prisma.deck.update({ where: { id }, data: { status: "building" } });
      return sseStream(async (send) => {
        send({ type: "start", count: designed.slides.length });
        for (let index = 0; index < designed.slides.length; index += 1) {
          send({ type: "slide", index, status: "notes", title: designed.slides[index].title, message: `Notes · ${designed.slides[index].title}` });
          designed.slides[index].notes ||= `Present the takeaway: ${designed.slides[index].title}. Support it with evidence and call out any open questions.`;
          await new Promise((resolve) => setTimeout(resolve, 280));
          send({ type: "slide", index, status: "done", title: designed.slides[index].title, message: `Ready · ${designed.slides[index].title}` });
        }
        send({ type: "exporting", message: "Saving the deck" });
        await prisma.deck.update({ where: { id }, data: { outlineJson: JSON.stringify(designed), count: designed.slides.length, status: "ready", activityAt: new Date() } });
        send({ type: "ready", id, message: "Deck ready" });
      }, request.signal);
    }
    const prior = await prisma.designSignature.findMany({ where: { userId: user.id }, select: { signature: true } });
    const locked = deck.theme && deck.theme !== "None" ? deck.theme : undefined;
    const designed = designFromApprovedPlan(plan, prior.map((row) => row.signature), locked);
    await prisma.deck.update({ where: { id }, data: { status: "building" } });
    return sseStream(async (send) => {
      send({ type: "start", count: designed.slides.length, message: `Design ${designed.design?.art || "set"} · ${designed.theme}` });
      const keys = await loadKeys(user.id);
      const styleSeed = designed.design?.seed ?? 1;
      const styleLine = `One consistent ${designed.design?.art || "editorial"} illustration style for ${designed.title}.`;
      for (let index = 0; index < designed.slides.length; index += 1) {
        const slide = designed.slides[index];
        send({ type: "slide", index, status: "design", title: slide.title, message: `Laying out ${slide.title}` });
        send({ type: "slide", index, status: "image", title: slide.title, message: `Image · ${slide.title}` });
        try {
          const file = await generateImageChain({
            prompt: `${styleLine} Slide: ${slide.title}. ${plan.slides[index]?.visual.imagePrompt || ""}`.trim(),
            seed: styleSeed,
            keys,
            onStatus: (message) => send({ type: "status", message: `${slide.title}: ${message}` }),
          });
          const mediaId = uid();
          const relative = await saveMedia(user.id, mediaId, extForMime(file.mime), file.bytes);
          await prisma.libraryItem.create({
            data: { userId: user.id, kind: "image", title: slide.title.slice(0, 80), href: `/images/${mediaId}`, preview: `/api/media/${mediaId}`, refId: mediaId, metaJson: JSON.stringify({ path: relative, mime: file.mime }) },
          });
          slide.image = { url: `/api/media/${mediaId}`, alt: slide.title, credit: file.modelId };
          await recordUsage({ userId: user.id, provider: file.provider, modelId: file.modelId, useCase: "images", promptTokens: 40, completionTokens: 1 });
        } catch {
          slide.image = { url: artworkSvg({ art: designed.design?.art || "editorial", accent: designed.design?.accent || "#111111", ink: designed.design?.ink || "#111111", bg: designed.design?.bg || "#ffffff", title: slide.title }), alt: slide.title, credit: "Deck artwork" };
          send({ type: "slide", index, status: "artwork", title: slide.title, message: `Artwork fallback · ${slide.title}` });
        }
        send({ type: "slide", index, status: "done", title: slide.title, message: `Ready · ${slide.title}` });
      }
      await prisma.designSignature.create({ data: { userId: user.id, deckId: id, signature: designed.design?.signature || designed.theme } });
      await prisma.deck.update({
        where: { id },
        data: {
          title: designed.title,
          theme: designed.theme,
          tone: designed.tone,
          outlineJson: JSON.stringify(designed),
          count: designed.slides.length,
          status: "ready",
          activityAt: new Date(),
        },
      });
      send({ type: "ready", id, message: "Deck ready" });
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
