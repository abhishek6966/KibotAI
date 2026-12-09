import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { generateDeckWithModel } from "@/lib/slides/engine/pipeline";
import { persistDesignedDeck } from "@/lib/slides/engine/storage";
import { designFromApprovedPlan } from "@/lib/slides/design-from-plan";
import { citeResearch, draftContentPlan, parseResearchedPlan, RESEARCH_ASK, researchQueries } from "@/lib/slides/content-plan";
import { applyBrand, parseBrand } from "@/lib/slides/deck-pro";
import { artworkSvg } from "@/lib/slides/artwork";
import { completeChat } from "@/lib/providers/chat";
import { bestModel } from "@/lib/providers/assign";
import { generateImageChecked } from "@/lib/providers/images";
import { prisma } from "@/lib/db";
import { chooseModel, extForMime, loadKeys, loadModels, recordUsage, saveMedia } from "@/lib/server/store";
import { uid } from "@/lib/utils";

const schema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  count: z.number().int().min(3).max(12).optional(),
  tone: z.string().max(40).optional(),
  theme: z.string().max(40).optional(),
  size: z.string().max(40).optional(),
  stage: z.enum(["plan", "design", "ready"]).optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    if (body.stage === "plan") {
      const plan = draftContentPlan(body.prompt, { count: body.count, tone: body.tone });
      const deck = await prisma.deck.create({
        data: {
          userId: user.id,
          title: plan.title,
          prompt: body.prompt,
          tone: plan.tone,
          theme: body.theme && body.theme !== "auto" ? body.theme : "None",
          size: body.size ?? "Standard",
          count: plan.slides.length,
          outlineJson: "[]",
          planJson: JSON.stringify(plan),
          status: "plan",
        },
      });
      const routed = skillsForRequest(request, "slides", body.prompt);
      void auditSkills(user.id, "slides", routed.skills.map((skill) => skill.id));
      return NextResponse.json({ id: deck.id, title: deck.title, stage: "plan", skills: routed.chips });
    }
    if (body.stage === "ready") {
      const fallbackPlan = draftContentPlan(body.prompt, { count: body.count ?? 10, tone: body.tone });
      const choice = await chooseModel(user, body.prompt, null);
      const keys = await loadKeys(user.id);
      const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
      let plan = fallbackPlan;
      if (choice.primary && key) {
        try {
          const queries = researchQueries(fallbackPlan.topic);
          const [researched, ...memos] = await Promise.all([
            completeChat({
              provider: choice.primary.provider,
              modelId: choice.primary.modelId,
              key,
              messages: [
                { role: "system", content: RESEARCH_ASK },
                { role: "user", content: `Topic: ${body.prompt}\nWrite ${fallbackPlan.slides.length} slides.` },
              ],
              temperature: 0.3,
            }),
            ...queries.map((query) => completeChat({
              provider: choice.primary.provider,
              modelId: choice.primary.modelId,
              key,
              messages: [{ role: "user", content: query }],
              temperature: 0.2,
            })),
          ]);
          plan = citeResearch(parseResearchedPlan(researched.text, fallbackPlan), memos.map((memo) => memo.text));
          const promptTokens = [researched, ...memos].reduce((sum, item) => sum + (item.promptTokens || 0), 0);
          const completionTokens = [researched, ...memos].reduce((sum, item) => sum + (item.completionTokens || 0), 0);
          await recordUsage({ userId: user.id, provider: choice.primary.provider, modelId: choice.primary.modelId, useCase: "slides", promptTokens, completionTokens });
        } catch {
          plan = fallbackPlan;
        }
      }
      const prior = await prisma.designSignature.findMany({ where: { userId: user.id }, select: { signature: true } });
      let designed = designFromApprovedPlan(plan, prior.map((row) => row.signature), body.theme && body.theme !== "auto" ? body.theme : undefined);
      const brand = parseBrand(user.brandJson);
      if (brand) designed = applyBrand(designed, brand);
      const models = await loadModels(user.id);
      const imageModel = bestModel(models, "images");
      const imageKey = imageModel ? keys.get(imageModel.provider) : undefined;
      const styleSeed = designed.design?.seed ?? 1;
      if (imageModel && imageKey && imageModel.capabilities.includes("image")) {
        for (const slide of designed.slides) {
          try {
            const file = await generateImageChecked({
              provider: imageModel.provider,
              modelId: imageModel.modelId,
              key: imageKey,
              prompt: `One consistent ${designed.design?.art || "editorial"} style for ${designed.title}. Slide: ${slide.title}`,
              seed: styleSeed,
            });
            const mediaId = uid();
            const relative = await saveMedia(user.id, mediaId, extForMime(file.mime), file.bytes);
            await prisma.libraryItem.create({
              data: { userId: user.id, kind: "image", title: slide.title.slice(0, 80), href: `/images/${mediaId}`, preview: `/api/media/${mediaId}`, refId: mediaId, metaJson: JSON.stringify({ path: relative, mime: file.mime, prompt: slide.title, collection: designed.title, tags: [designed.design?.art || "deck"], seed: styleSeed }) },
            });
            slide.image = { url: `/api/media/${mediaId}`, alt: slide.title, credit: imageModel.displayName };
          } catch {
            slide.image = slide.image ?? { url: artworkSvg({ art: designed.design?.art || "editorial", accent: designed.design?.accent || "#111", ink: designed.design?.ink || "#111", bg: designed.design?.bg || "#fff", title: slide.title }), alt: slide.title, credit: "Deck artwork" };
          }
        }
      }
      const deck = await persistDesignedDeck(user.id, body.prompt, designed, body.size);
      await prisma.deck.update({ where: { id: deck.id }, data: { planJson: JSON.stringify(plan) } });
      await prisma.designSignature.create({ data: { userId: user.id, deckId: deck.id, signature: designed.design?.signature || designed.theme } });
      const routed = skillsForRequest(request, "slides", body.prompt);
      void auditSkills(user.id, "slides", routed.skills.map((skill) => skill.id));
      return NextResponse.json({ id: deck.id, title: deck.title, stage: "ready", skills: routed.chips });
    }
    const count = body.count ?? 9;
    const choice = await chooseModel(user, body.prompt, null);
    const keys = await loadKeys(user.id);
    const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
    let designed = designDeckLocal({ prompt: body.prompt, count, tone: body.tone, theme: body.theme });
    if (choice.primary && key) {
      designed = await generateDeckWithModel({
        prompt: body.prompt,
        count,
        tone: body.tone,
        theme: body.theme,
        model: choice.primary,
        key,
        recordUsage: (usage) => recordUsage({ userId: user.id, useCase: "slides", ...usage }),
      });
    }
    const deck = await persistDesignedDeck(user.id, body.prompt, designed, body.size);
    const routed = skillsForRequest(request, "slides", body.prompt);
    void auditSkills(user.id, "slides", routed.skills.map((skill) => skill.id));
    return NextResponse.json({ id: deck.id, title: deck.title, designed, skills: routed.chips });
  } catch (error) {
    return fail(error);
  }
}
