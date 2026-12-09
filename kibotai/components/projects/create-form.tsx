"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/bits";

export function CreateProject({ suggested }: { suggested: string }) {
  const router = useRouter();
  const [name, setName] = useState("harbor-goods");
  const [parent, setParent] = useState(suggested);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    const response = await fetch("/api/projects/scaffold", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(localStorage.getItem("kibotai-project-folders") === "deny" ? { "x-kibotai-project-folders": "deny" } : {}) },
      body: JSON.stringify({ name, parent, confirmed: true }),
    });
    const body = await response.json();
    if (!response.ok) return setError(body.error || "Could not create the folder.");
    router.push(`/projects/${body.id}`);
    router.refresh();
  }

  return (
    <form className="mt-6 grid gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4" onSubmit={(event) => { event.preventDefault(); if (confirmed) void create(); }}>
      <h2 className="font-medium">New project folder</h2>
      <p className="text-sm text-muted">The browser cannot see your disk. Type the parent path and confirm it. On Windows the usual place is C:\Users\you\KibotAI Projects. The Desktop Helper is what runs commands on that machine.</p>
      <TextInput aria-label="Project name" value={name} onChange={(event) => setName(event.target.value)} />
      <TextInput aria-label="Parent folder" value={parent} onChange={(event) => { setParent(event.target.value); setConfirmed(false); }} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> Create {parent}/{name} with src, assets, docs, exports, logs, and .kibotai</label>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <Button type="submit" disabled={!confirmed}>Create folder</Button>
    </form>
  );
}
