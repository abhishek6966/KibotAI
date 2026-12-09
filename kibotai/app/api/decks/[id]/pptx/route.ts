import { prisma } from "@/lib/db";
import { designedDeckToPptx } from "@/lib/slides/pptx";
import { stampSlideMotion, type TransitionName } from "@/lib/slides/motion";
import { applyBrand, parseBrand } from "@/lib/slides/deck-pro";
import { apiUser, unauthorized } from "@/lib/server/http";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { restoreDesignedDeck } from "@/lib/slides/engine/sanitize";
import { mediaFilePath } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
  if (!deck) return new Response("Not found", { status: 404 });
  const fallback = designDeckLocal({ prompt: deck.prompt, tone: deck.tone, theme: deck.theme, count: deck.count });
  const designed = restoreDesignedDeck(deck.outlineJson, fallback);
  const mediaIds = [...new Set(designed.slides.flatMap((slide) => slide.media?.map((media) => media.id) ?? []))];
  const assets = mediaIds.length
    ? await prisma.libraryItem.findMany({ where: { userId: user.id, kind: "slide_media", id: { in: mediaIds } }, select: { id: true, metaJson: true } })
    : [];
  const mediaFiles = Object.fromEntries(assets.flatMap((asset) => {
    const meta = jsonParse<{ path?: string; mime?: string }>(asset.metaJson, {});
    return meta.path && meta.mime ? [[asset.id, { path: mediaFilePath(meta.path), mime: meta.mime }]] : [];
  }));
  const brand = parseBrand(user.brandJson);
  const branded = brand ? applyBrand({ ...designed, theme: deck.theme || designed.theme }, brand) : { ...designed, theme: deck.theme || designed.theme };
  const plain = await designedDeckToPptx({
    title: deck.title,
    deck: branded,
    mediaFiles,
  });
  const motion = (designed.motion || "fade") as TransitionName;
  const bytes = await stampSlideMotion(Buffer.from(plain), designed.slides.map(() => motion));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="${deck.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pptx"`,
    },
  });
}
