import { SKILL_IDS, packBody, skillForPrompt, type SkillId } from "@/lib/skills/packs";

export type SkillDoc = { name: string; description: string; body: string };

const BUILTIN: SkillDoc[] = SKILL_IDS.map((id) => ({
  name: id,
  description: packBody(id).split(".")[0] ?? id,
  body: packBody(id),
}));

export function skillMarkdown(skill: SkillDoc) {
  return `---\nname: ${skill.name}\ndescription: ${skill.description}\n---\n\n${skill.body}\n`;
}

/** Load packs whose name or description shares words with the task. Built-ins stay available; user skills are added beside them. */
export function matchSkills(prompt: string, extra: SkillDoc[] = [], limit = 3): SkillDoc[] {
  const words = new Set(prompt.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2));
  const builtinIds = new Set(skillForPrompt(prompt));
  const chosen: SkillDoc[] = BUILTIN.filter((skill) => builtinIds.has(skill.name as SkillId));
  const ranked = extra
    .map((skill) => {
      const hay = `${skill.name} ${skill.description}`.toLowerCase();
      let score = 0;
      for (const word of words) if (hay.includes(word)) score += 1;
      if (prompt.toLowerCase().includes(skill.name.toLowerCase())) score += 3;
      return { skill, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  for (const row of ranked) {
    if (chosen.length >= limit) break;
    if (!chosen.some((skill) => skill.name === row.skill.name)) chosen.push(row.skill);
  }
  return chosen.slice(0, limit);
}

/** A saved workflow is only a proposal until the person confirms it. */
export function proposeSkill(workflow: string): SkillDoc & { confirm: true } {
  const clean = workflow.trim().replace(/\s+/g, " ");
  const name = clean.split(" ").slice(0, 4).join("-").toLowerCase().replace(/[^a-z0-9-]/g, "") || "saved-workflow";
  return {
    name,
    description: clean.slice(0, 140),
    body: `When this comes up again:\n${clean}`,
    confirm: true,
  };
}

export function confirmedSkill(proposal: SkillDoc & { confirm?: boolean }, confirmed: boolean): SkillDoc | null {
  if (!confirmed) return null;
  return { name: proposal.name, description: proposal.description, body: proposal.body };
}
