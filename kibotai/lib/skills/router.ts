import { LIBRARY, type LibrarySkill, type Studio } from "@/lib/skills/library";

export type SkillPrefs = { disabled?: string[]; pinned?: string[] };

export type RoutedSkill = { id: string; title: string; section: string };

const cache = new Map<string, RoutedSkill[]>();

function score(skill: LibrarySkill, studio: Studio, prompt: string, prefs: SkillPrefs) {
  if (prefs.disabled?.includes(skill.id)) return -1;
  if (!skill.tools.includes(studio) && studio !== "chat") return -1;
  let value = skill.tools.includes(studio) ? 1 : 0;
  if (skill.intent && new RegExp(skill.intent, "i").test(prompt)) value += 4;
  if (prefs.pinned?.includes(skill.id) && skill.tools.includes(studio)) value += 6;
  return value;
}

/** Pick at most three skills for this studio and prompt. Only their short sections are returned. */
export function routeSkills(studio: Studio, prompt: string, prefs: SkillPrefs = {}): RoutedSkill[] {
  const key = `${studio}|${prompt.slice(0, 240).toLowerCase()}|${(prefs.disabled ?? []).join(",")}|${(prefs.pinned ?? []).join(",")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const ranked = LIBRARY.map((skill) => ({ skill, value: score(skill, studio, prompt, prefs) }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.skill.title.localeCompare(b.skill.title));
  const picked = ranked.slice(0, 3).map((row) => ({ id: row.skill.id, title: row.skill.title, section: row.skill.section }));
  if (!picked.length) {
    const fallback = LIBRARY.find((skill) => skill.tools.includes(studio));
    if (fallback) picked.push({ id: fallback.id, title: fallback.title, section: fallback.section });
  }
  cache.set(key, picked);
  return picked;
}

export function skillGuidance(skills: RoutedSkill[]) {
  return skills.map((skill) => `${skill.title}: ${skill.section}`).join("\n");
}

export function skillChips(skills: RoutedSkill[]) {
  return skills.map(({ id, title }) => ({ id, title }));
}

export function parseSkillPrefs(header: string | null): SkillPrefs {
  if (!header) return {};
  try {
    const parsed = JSON.parse(header) as SkillPrefs;
    return { disabled: parsed.disabled ?? [], pinned: parsed.pinned ?? [] };
  } catch {
    return {};
  }
}
