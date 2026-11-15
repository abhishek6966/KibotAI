import "server-only";
import { prisma } from "@/lib/db";
import { parseSkillPrefs, routeSkills, skillChips, skillGuidance, type SkillPrefs } from "@/lib/skills/router";
import type { Studio } from "@/lib/skills/library";

export function skillsForRequest(request: Request, studio: Studio, prompt: string) {
  const prefs: SkillPrefs = parseSkillPrefs(request.headers.get("x-kibotai-skill-prefs"));
  const skills = routeSkills(studio, prompt, prefs);
  return { skills, chips: skillChips(skills), guidance: skillGuidance(skills) };
}

export async function auditSkills(userId: string, studio: Studio, ids: string[]) {
  if (!ids.length) return;
  try {
    await prisma.agentAudit.create({
      data: { userId, agentName: studio, action: "skills", decision: "used", detail: ids.join(",") },
    });
  } catch {
    /* audit is best-effort if the table is not migrated yet */
  }
}
