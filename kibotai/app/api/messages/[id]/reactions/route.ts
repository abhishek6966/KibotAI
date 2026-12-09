import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { REACTION_EMOJIS, toggleReaction } from "@/lib/chat/reply";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";

const schema = z.object({ emoji: z.string().min(1).max(8) });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    if (!REACTION_EMOJIS.includes(body.emoji as (typeof REACTION_EMOJIS)[number])) {
      return NextResponse.json({ error: "That reaction is not available." }, { status: 400 });
    }
    const message = await prisma.message.findFirst({ where: { id, conversation: { userId: user.id } } });
    if (!message) return NextResponse.json({ error: "Message not found." }, { status: 404 });
    const reactions = toggleReaction(jsonParse<string[]>(message.reactions, []), body.emoji);
    await prisma.message.update({ where: { id }, data: { reactions: JSON.stringify(reactions) } });
    return NextResponse.json({ reactions });
  } catch (error) {
    return fail(error);
  }
}
