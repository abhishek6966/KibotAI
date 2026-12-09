import { apiUser, sseStream, unauthorized, fail } from "@/lib/server/http";
import { runResearch } from "@/lib/research/run";
import { chooseModel, loadKeys } from "@/lib/server/store";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { question } = (await request.json()) as { question?: string };
    if (!question?.trim()) return fail(new Error("Ask a question."));
    return sseStream(async (send) => {
      const routed = skillsForRequest(request, "research", question);
      void auditSkills(user.id, "research", routed.skills.map((skill) => skill.id));
      send({ type: "skills", skills: routed.chips });
      const choice = await chooseModel(user, question, null);
      const keys = await loadKeys(user.id);
      const llm = choice.primary && keys.get(choice.primary.provider)
        ? { provider: choice.primary.provider, modelId: choice.primary.modelId, key: keys.get(choice.primary.provider)! }
        : null;
      if (!llm) send({ type: "status", message: "No chat key is set. Building a cited extract from public pages." });
      const result = await runResearch({
        question,
        keys,
        llm,
        signal: request.signal,
        onStatus: (event) => send(event),
      });
      send({ type: "report", report: result.report, tried: result.tried, errors: result.errors });
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
