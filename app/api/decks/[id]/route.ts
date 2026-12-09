import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";
import type { SlideOutline } from "@/lib/slides/outline";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { sanitizeDesignedDeck } from "@/lib/slides/engine/sanitize";
import { themeIdFromName } from "@/lib/slides/engine/themes";
import { parseContentPlan } from "@/lib/slides/content-plan";

const schema = z.object({
  outline: z.array(z.object({ id: z.string(), title: z.string().min(1).max(200), bullets: z.array(z.string().max(800)).max(12), notes: z.string().max(4000).optional() }).passthrough()).min(1).max(20).optional(),
  title: z.string().max(120).optional(),
  theme: z.string().max(40).optional(),
  size: z.string().max(40).optional(),
  designed: z.unknown().optional(),
  plan: z.unknown().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
  if (!deck) return NextResponse.json({ error: "Deck not found." }, { status: 404 });
  return NextResponse.json({ ...deck, outline: jsonParse<SlideOutline[]>(deck.outlineJson, []), createdAt: deck.createdAt.toISOString(), updatedAt: deck.updatedAt.toISOString(), activityAt: deck.activityAt.toISOString() });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const deck = await prisma.deck.findFirst({ where: { id, userId: user.id } });
    if (!deck) return NextResponse.json({ error: "Deck not found." }, { status: 404 });
    const body = schema.parse(await request.json());
    let outlineJson = body.outline ? JSON.stringify(body.outline) : deck.outlineJson;
    let count = body.outline ? body.outline.length : deck.count;
    if (body.designed !== undefined) {
      const fallback = designDeckLocal({ prompt: deck.prompt, tone: deck.tone, theme: deck.theme, count: deck.count });
      const sanitized = sanitizeDesignedDeck(body.designed, fallback);
      if (!sanitized.accepted) return NextResponse.json({ error: "The designed deck is invalid." }, { status: 400 });
      const designed = {
        ...sanitized.deck,
        title: body.title?.trim() || sanitized.deck.title,
        theme: themeIdFromName(body.theme ?? sanitized.deck.theme),
      };
      outlineJson = JSON.stringify(designed);
      count = designed.slides.length;
    }
    let planJson = deck.planJson;
    if (body.plan !== undefined) {
      const plan = parseContentPlan(body.plan);
      if (!plan) return NextResponse.json({ error: "The content plan needs a title and at least three slides with three bullets each." }, { status: 400 });
      planJson = JSON.stringify(plan);
      count = plan.slides.length;
    }
    const updated = await prisma.deck.update({
      where: { id },
      data: {
        title: body.title ?? deck.title,
        theme: body.theme ?? deck.theme,
        size: body.size ?? deck.size,
        outlineJson,
        planJson,
        count,
        activityAt: new Date(),
      },
    });
    return NextResponse.json({ id: updated.id, outline: jsonParse(updated.outlineJson, []) });
  } catch (error) {
    return fail(error);
  }
}
