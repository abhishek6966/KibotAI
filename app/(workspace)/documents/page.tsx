"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SkillChips, skillPrefHeader } from "@/components/skills/chips";
import { Button } from "@/components/ui/button";
import { Composer, ComposerField } from "@/components/ui/bits";
import { StudioHero } from "@/components/studios/hero";

const TEMPLATES = ["One-page brief", "Decision memo", "Meeting notes", "Customer letter"];

export default function DocumentsPage() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [skills, setSkills] = useState<{ id: string; title: string }[]>([]);
  const [docs, setDocs] = useState<{ id: string; title: string; href: string }[]>([]);
  useEffect(() => {
    void fetch("/api/documents").then((response) => response.json()).then((body) => setDocs(body.items || [])).catch(() => setDocs([]));
  }, []);
  return (
    <div className="pb-10">
      <StudioHero scene="docs" title="What do you need written?" subtitle="A memo, a brief, a one-pager. Draft it here, then export Word or PDF.">
        <form onSubmit={async (event) => { event.preventDefault(); const response = await fetch("/api/documents", { method: "POST", headers: { "Content-Type": "application/json", ...skillPrefHeader() }, body: JSON.stringify({ prompt }) }); const body = await response.json(); if (!response.ok) return setError(body.error || "Could not draft."); setSkills(body.skills ?? []); router.push(`/documents/${body.id}`); }}>
          <Composer className="p-3">
            <label className="sr-only" htmlFor="doc-prompt">Document brief</label>
            <ComposerField id="doc-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="A one-page brief for the spring linen drop" />
            <div className="flex justify-end px-2 pb-1"><Button type="submit">Draft</Button></div>
          </Composer>
        </form>
      </StudioHero>
      <div className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-2 px-4">
        {TEMPLATES.map((item) => <button type="button" key={item} className="h-10 rounded-full border border-line bg-surface px-3 text-sm" onClick={() => setPrompt(item)}>{item}</button>)}
      </div>
      <div className="mx-auto max-w-3xl px-4"><SkillChips skills={skills} /></div>
      {error ? <p className="mt-3 text-center text-sm text-danger">{error}</p> : null}
      {docs.length ? (
        <ul className="mx-auto mt-8 max-w-3xl space-y-2 px-4">
          {docs.map((doc) => (
            <li key={doc.id}><a className="block rounded-2xl border border-line bg-surface px-4 py-3" href={doc.href}>{doc.title}</a></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
