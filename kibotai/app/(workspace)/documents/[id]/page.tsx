"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function DocumentPage() {
  const params = useParams<{ id: string }>();
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    void fetch(`/api/documents/${params.id}`).then((response) => response.json()).then((body) => { setTitle(body.title ?? ""); setMarkdown(body.markdown ?? ""); });
  }, [params.id]);

  function wrap(marker: string) {
    setMarkdown((current) => `${current}${current.endsWith("\n") || !current ? "" : "\n"}${marker}`);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-medium">{title}</h1>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button type="button" className="h-10 rounded-lg bg-sidebar px-3" onClick={() => wrap("**bold**")}>Bold</button>
        <button type="button" className="h-10 rounded-lg bg-sidebar px-3" onClick={() => wrap("*italic*")}>Italic</button>
        <button type="button" className="h-10 rounded-lg bg-sidebar px-3" onClick={() => wrap("## Heading")}>Heading</button>
        <a className="inline-flex h-10 items-center rounded-lg bg-sidebar px-3" href={`/api/documents/${params.id}?format=docx`}>DOCX</a>
        <a className="inline-flex h-10 items-center rounded-lg bg-sidebar px-3" href={`/api/documents/${params.id}?format=pdf`}>PDF</a>
      </div>
      <label className="sr-only" htmlFor="doc-body">Document</label>
      <textarea id="doc-body" value={markdown} onChange={(event) => setMarkdown(event.target.value)} className="mt-3 min-h-[420px] w-full rounded-[20px] border border-line p-4" />
      <div className="mt-3 flex gap-2">
        <button type="button" className="h-11 rounded-full bg-ink px-4 text-white" onClick={async () => { await fetch(`/api/documents/${params.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markdown, title }) }); setNote("Saved."); }}>Save</button>
        <button type="button" className="h-11 rounded-full bg-sidebar px-4" onClick={() => { setMarkdown((current) => current.replace(/\s+/g, " ").trim()); setNote("Tightened locally. Add a chat key to rewrite with a model."); }}>Rewrite</button>
      </div>
      {note ? <p className="mt-2 text-sm text-muted">{note}</p> : null}
    </div>
  );
}
