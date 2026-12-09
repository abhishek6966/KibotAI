"use client";

import { useEffect, useState } from "react";
import { LIBRARY, STUDIOS, type Studio } from "@/lib/skills/library";
import { Button } from "@/components/ui/button";
import { TextArea, TextInput } from "@/components/ui/bits";

type Prefs = { disabled: string[]; pinned: string[] };

const KEY = "kibotai-skill-prefs";

function load(): Prefs {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "{}") as Prefs;
    return { disabled: parsed.disabled ?? [], pinned: parsed.pinned ?? [] };
  } catch {
    return { disabled: [], pinned: [] };
  }
}

export function SkillsSettings() {
  const [prefs, setPrefs] = useState<Prefs>({ disabled: [], pinned: [] });
  const [studio, setStudio] = useState<Studio | "all">("all");
  const [name, setName] = useState("");
  const [section, setSection] = useState("");
  const [custom, setCustom] = useState<{ id: string; title: string; section: string; credit: string }[]>([]);

  useEffect(() => { setPrefs(load()); }, []);

  function save(next: Prefs) {
    setPrefs(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }

  function toggle(id: string) {
    const disabled = prefs.disabled.includes(id) ? prefs.disabled.filter((item) => item !== id) : [...prefs.disabled, id];
    save({ ...prefs, disabled });
  }

  function pin(id: string) {
    const pinned = prefs.pinned.includes(id) ? prefs.pinned.filter((item) => item !== id) : [...prefs.pinned, id].slice(0, 3);
    save({ ...prefs, pinned });
  }

  const rows = LIBRARY.filter((skill) => studio === "all" || skill.tools.includes(studio));

  return (
    <div>
      <h1 className="text-2xl font-medium">Skills</h1>
      <p className="mt-1 text-sm text-muted">Each reply loads at most three short sections. Credits are the upstream projects. The text here is a summary, not a copy of those repos.</p>
      <div className="mt-3 flex flex-wrap gap-1">
        <Button size="sm" variant={studio === "all" ? "default" : "secondary"} onClick={() => setStudio("all")}>All</Button>
        {STUDIOS.map((item) => <Button key={item} size="sm" variant={studio === item ? "default" : "secondary"} onClick={() => setStudio(item)}>{item}</Button>)}
      </div>
      <ul className="mt-4 space-y-2">
        {rows.map((skill) => {
          const off = prefs.disabled.includes(skill.id);
          const pinned = prefs.pinned.includes(skill.id);
          return (
            <li key={skill.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{skill.title}</p>
                <span className="text-xs text-muted">{skill.tools.join(", ")}</span>
                <span className="ml-auto flex gap-1">
                  <Button size="sm" variant={pinned ? "default" : "secondary"} onClick={() => pin(skill.id)}>{pinned ? "Pinned" : "Pin"}</Button>
                  <Button size="sm" variant={off ? "danger" : "secondary"} onClick={() => toggle(skill.id)}>{off ? "Off" : "On"}</Button>
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{skill.section}</p>
              <p className="mt-1 text-xs text-muted">Credit: {skill.credit} · {skill.license}</p>
            </li>
          );
        })}
      </ul>
      <form className="mt-6 grid gap-2" onSubmit={(event) => { event.preventDefault(); if (!name.trim() || !section.trim()) return; setCustom((current) => [...current, { id: name.trim().toLowerCase().replace(/\s+/g, "-"), title: name.trim(), section: section.trim(), credit: "Added in Settings" }]); setName(""); setSection(""); }}>
        <h2 className="font-medium">Add a skill</h2>
        <TextInput aria-label="Skill name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" />
        <TextArea aria-label="Skill section" value={section} onChange={(event) => setSection(event.target.value)} placeholder="The short instruction to inject" className="min-h-20" />
        <Button type="submit" className="justify-self-start">Add</Button>
      </form>
      {custom.length ? <ul className="mt-3 space-y-1 text-sm">{custom.map((skill) => <li key={skill.id}>{skill.title}: {skill.section}</li>)}</ul> : null}
    </div>
  );
}
