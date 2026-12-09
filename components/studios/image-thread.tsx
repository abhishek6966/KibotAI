"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { methodLabel, type ImageThreadTurn } from "@/lib/images/thread";
import type { ImageVersion } from "@/lib/images/library-index";
import { Button } from "@/components/ui/button";
import { Composer, ComposerField } from "@/components/ui/bits";

type Payload = {
  id: string;
  title: string;
  preview: string | null;
  prompt: string;
  activeVersionId?: string;
  versions: ImageVersion[];
  thread: ImageThreadTurn[];
  labeled?: boolean;
  label?: string;
};

export function ImageDetail({ initial }: { initial: Payload }) {
  const [data, setData] = useState(initial);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [compare, setCompare] = useState(false);
  const [left, setLeft] = useState(0);
  const versions = data.versions.length ? data.versions : [{ id: data.id, title: data.title, preview: data.preview || "", parentId: "", tags: [], collection: "", prompt: data.prompt, createdAt: "" }];
  const activeIndex = Math.max(0, versions.findIndex((item) => item.id === data.activeVersionId || item.preview === data.preview));
  const active = versions[activeIndex] ?? versions[0];
  const previous = versions[Math.max(0, activeIndex - 1)];
  const shown = useMemo(() => (data.thread.length ? data.thread : [{ id: "v1", role: "assistant" as const, text: data.prompt, preview: active?.preview, versionId: active?.id, createdAt: "" }]), [active?.id, active?.preview, data.prompt, data.thread]);

  async function send() {
    const prompt = text.trim();
    if (!prompt) return;
    setPending(true);
    setError("");
    setStatus("Editing this image…");
    setText("");
    try {
      const response = await fetch(`/api/images/${data.id}/thread`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }) });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error || "The edit did not come back.");
        return;
      }
      setData(body);
      setStatus(body.label || methodLabel(body.method, body.labeled));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The edit failed.");
    } finally {
      setPending(false);
    }
  }

  async function activate(versionId: string) {
    const response = await fetch(`/api/images/${data.id}/thread`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activeId: versionId }) });
    const body = await response.json();
    if (response.ok) setData(body);
  }

  const src = (preview: string) => (preview.includes("?") ? `${preview}&cb=1` : `${preview}?inline=1`);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <Link href="/images" className="text-sm">Back</Link>
      <h1 className="mt-3 text-2xl font-medium">{data.title}</h1>
      <p className="mt-1 text-sm text-muted">{data.prompt}</p>
      <div className="group relative mt-4 overflow-hidden rounded-[24px] bg-sidebar">
        {compare && previous && active ? (
          <div className="grid gap-2 bg-black/40 p-2 md:grid-cols-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(previous.preview)} alt="Previous version" className="max-h-[70vh] w-full object-contain" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(active.preview)} alt="Current version" className="max-h-[70vh] w-full object-contain" />
          </div>
        ) : active?.preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src(active.preview)} alt={data.title} className="max-h-[70vh] w-full object-contain" />
        ) : null}
        <div className="absolute right-3 top-3 flex flex-wrap gap-2">
          <Link href={`/images/${data.id}/edit`} className="rounded-full bg-black/75 px-3 py-2 text-sm text-white">Open in editor</Link>
          {active?.preview ? <a href={active.preview} download className="rounded-full bg-black/75 px-3 py-2 text-sm text-white">Download</a> : null}
          <button type="button" className="rounded-full bg-black/75 px-3 py-2 text-sm text-white" onClick={() => setCompare((value) => !value)}>{compare ? "Hide compare" : "Compare"}</button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {versions.map((version, index) => (
          <button key={version.id} type="button" aria-pressed={version.id === active?.id} className={`rounded-full px-3 py-1 text-sm ${version.id === active?.id ? "bg-ink text-white" : "bg-sidebar"}`} onClick={() => { setLeft(index); void activate(version.id); }}>
            v{index + 1}
          </button>
        ))}
        <Button size="sm" variant="secondary" onClick={() => active && void activate(versions[0]?.id || "")}>Restore v1</Button>
      </div>
      <section className="mt-6 space-y-3">
        <h2 className="text-sm font-medium">Follow-up edits</h2>
        {shown.map((turn) => (
          <article key={turn.id} className={`rounded-2xl px-4 py-3 text-sm ${turn.role === "user" ? "ml-8 bg-ink text-white" : "mr-8 bg-sidebar"}`}>
            <p>{turn.text}</p>
            {turn.labeled ? <p className="mt-1 text-xs opacity-80">{methodLabel(turn.method, true)}</p> : null}
          </article>
        ))}
        {status ? <p className="text-sm text-muted" role="status">{status}</p> : null}
        {error ? <p className="rounded-2xl bg-info px-4 py-3 text-sm text-info-ink" role="status">{error}</p> : null}
        <form onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <Composer className="flex items-end gap-2 p-2">
            <label className="sr-only" htmlFor="image-followup">Edit prompt</label>
            <ComposerField id="image-followup" value={text} onChange={(event) => setText(event.target.value)} placeholder="make it night, remove the umbrella, make the cat orange…" />
            <Button type="submit" disabled={pending}>{pending ? "Editing…" : "Apply"}</Button>
          </Composer>
        </form>
      </section>
      <p className="sr-only">{left}</p>
    </div>
  );
}
