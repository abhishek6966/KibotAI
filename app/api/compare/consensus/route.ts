import { NextResponse } from "next/server";
import { z } from "zod";
import { localConsensus } from "@/lib/memory/text";
import { completeChat } from "@/lib/providers/chat";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { chooseModel, loadKeys } from "@/lib/server/store";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

const schema = z.object({
  prompt: z.string().min(1),
  columns: z.array(z.object({ name: z.string(), text: z.string() })).min(1).max(5),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const routed = skillsForRequest(request, "compare", body.prompt);
    void auditSkills(user.id, "compare", routed.skills.map((skill) => skill.id));
    const fallback = localConsensus(body.prompt, body.columns);
    const choice = await chooseModel(user, body.prompt, null);
    const keys = await loadKeys(user.id);
    const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
    if (!choice.primary || !key) return NextResponse.json({ text: fallback, source: "local", skills: routed.chips });
    const result = await completeChat({
      provider: choice.primary.provider,
      modelId: choice.primary.modelId,
      key,
      messages: [{ role: "system", content: routed.guidance }, { role: "user", content: `Combine these answers into one. Keep disagreements visible.\n\n${fallback}` }],
    });
    return NextResponse.json({ text: result.text || fallback, source: choice.primary.modelId, skills: routed.chips });
  } catch (error) {
    return fail(error);
  }
}
