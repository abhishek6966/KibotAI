import { NextResponse } from "next/server";
import { z } from "zod";
import { completeChat } from "@/lib/providers/chat";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { chooseModel, loadKeys, recordUsage } from "@/lib/server/store";
import { prisma } from "@/lib/db";
import { completeTurn } from "@/lib/gateway/complete-turn";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { parseDeckAssistantResponse } from "@/lib/slides/engine/assistant";
import { editDeckLocally } from "@/lib/slides/nl-edit";
import { restoreDesignedDeck, sanitizeDesignedDeck } from "@/lib/slides/engine/sanitize";

const schema = z.object({
  instruction: z.string().trim().min(1).max(2000),
  slideIndex: z.number().int().min(0).optional(),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().max(1200),
  })).max(8).optional(),
  deck: z.unknown().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    const stored = await prisma.deck.findFirst({ where: { id, userId: user.id } });
    if (!stored) return NextResponse.json({ error: "Deck not found." }, { status: 404 });

    const fallback = designDeckLocal({ prompt: stored.prompt, tone: stored.tone, theme: stored.theme, count: stored.count });
    const persistedDeck = restoreDesignedDeck(stored.outlineJson, fallback);
    const incoming = body.deck === undefined ? null : sanitizeDesignedDeck(body.deck, persistedDeck);
    const current = incoming?.accepted && incoming.deck.slides.length === persistedDeck.slides.length
      ? incoming.deck
      : persistedDeck;
    if (body.slideIndex !== undefined && body.slideIndex >= current.slides.length) {
      return NextResponse.json({ error: "The selected slide no longer exists." }, { status: 400 });
    }

    const keys = await loadKeys(user.id);
    const choice = await chooseModel(user, body.instruction, null, new Set(keys.keys()));
    if (!choice.chain.length) {
      const local = editDeckLocally(current, body.instruction, body.slideIndex);
      return NextResponse.json({ reply: local.reply, deck: local.deck, model: "local" });
    }

    const scope = body.slideIndex === undefined
      ? "Improve the full presentation."
      : `Focus on slide ${body.slideIndex + 1}. Update only that slide and preserve all other slides.`;
    const completion = await completeTurn({
      chain: choice.chain,
      keys,
      messages: [
        {
          role: "system",
          content: `You are a presentation editor. Follow the user's editing request and modify the supplied deck directly. ${scope}
Keep the deck's subject and audience. Improve clarity, specificity, narrative, and visual choices when asked. For visual redesign requests, update the relevant theme, layout, icon/icons, text styles, charts, tables, or existing media placement and size instead of only rewriting text. Preserve every uploaded media item's id, kind, and filename unless the user specifically asks to remove it; never invent uploaded media ids or claim to edit an uploaded file's pixels. Preserve correct facts and sources; never invent metrics or citations. Keep all slide ids stable. Return only JSON with exactly these fields: {"reply":"briefly describe changes","deck":<complete updated deck JSON>}. The deck must retain the existing slide count. Include every existing deck field and slide field, including layout, bullets, notes, icon, sources, and any chart, KPI, table, timeline, or media data. Do not wrap JSON in markdown.`,
        },
        ...(body.history ?? []).map((message) => ({ role: message.role, content: message.content })),
        {
          role: "user",
          content: `${body.instruction}\n\nCurrent deck:\n${JSON.stringify(current)}`,
        },
      ],
      complete: (model, key, messages) => completeChat({
        provider: model.provider,
        modelId: model.modelId,
        key,
        messages,
        temperature: 0.3,
      }),
    });
    const model = completion.model;
    await recordUsage({
      userId: user.id,
      provider: model.provider,
      modelId: model.modelId,
      useCase: "slides",
      promptTokens: completion.promptTokens,
      completionTokens: completion.completionTokens,
    });
    const parsed = parseDeckAssistantResponse(completion.text, current);
    if (!parsed) {
      const local = editDeckLocally(current, body.instruction, body.slideIndex);
      return NextResponse.json({ reply: local.reply, deck: local.deck, model: "local" });
    }
    return NextResponse.json({ ...parsed, model: model.displayName });
  } catch (error) {
    return fail(error);
  }
}
