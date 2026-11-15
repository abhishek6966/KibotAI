export function SkillChips({ skills }: { skills: { id: string; title: string }[] }) {
  if (!skills.length) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <span>Skills used</span>
      {skills.map((skill) => (
        <span key={skill.id} className="rounded-full border border-line bg-sidebar px-2 py-0.5 text-ink">{skill.title}</span>
      ))}
    </p>
  );
}

export function skillPrefHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("kibotai-skill-prefs");
    return raw ? { "x-kibotai-skill-prefs": raw } : {};
  } catch {
    return {};
  }
}
