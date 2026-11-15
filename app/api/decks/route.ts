import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { generateDeckWithModel } from "@/lib/slides/engine/pipeline";
import { persistDesignedDeck } from "@/lib/slides/engine/storage";
import { chooseModel, loadKeys, recordUsage } from "@/lib/server/store";

const schema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  count: z.number().int().min(3).max(12).optional(),
  tone: z.string().max(40).optional(),
  theme: z.string().max(40).optional(),
  size: z.string().max(40).optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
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
