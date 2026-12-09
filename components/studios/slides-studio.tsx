"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { speakerNote, type SlideOutline, slideMarkdown, parseSlideMarkdown } from "@/lib/slides/outline";
import { SlideCanvas } from "@/components/studios/slide-canvas";
import { Button } from "@/components/ui/button";
import { Composer, ComposerField } from "@/components/ui/bits";
import { Select } from "@/components/ui/select";
import { StudioHero } from "@/components/studios/hero";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { ENGINE_THEMES } from "@/lib/slides/engine/themes";
import { SlideRenderer } from "@/components/studios/slide-renderer";

const DECK_TEMPLATES = [
  { title: "Monkeys: a field guide", prompt: "Monkeys: habitats, diets, and social behavior.", theme: "meadow" },
  { title: "Investor pitch", prompt: "Startup investor pitch: opportunity, business model, proof, and ask.", theme: "signal" },
  { title: "Quarterly business review", prompt: "Quarterly business review: outcomes, risks, and next-quarter priorities.", theme: "ledger" },
];

export function SlidesHome({ prompt = "", decks = [] }: { prompt?: string; decks?: { id: string; title: string }[] }) {
  const router = useRouter();
  const [text, setText] = useState(prompt);
  const [count, setCount] = useState(10);
  const [tone, setTone] = useState("Professional");
  const [size, setSize] = useState("Standard");
  const [theme, setTheme] = useState("auto");
  const [more, setMore] = useState(false);
  const [tab, setTab] = useState<"templates" | "decks">("templates");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [sheets, setSheets] = useState<string[]>([]);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [creating, setCreating] = useState("");
  const templatePreviews = useMemo(() => DECK_TEMPLATES.map((template) => ({
    ...template,
    preview: designDeckLocal({ prompt: template.prompt, count: 9, theme: template.theme }),
  })), []);

  async function draft() {
    setError("");
    try {
      const response = await fetch("/api/decks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: text, count, tone, theme: theme === "auto" ? undefined : theme, size, stage: "ready" }) });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error || "Could not create the presentation.");
        return;
      }
      router.push(`/slides/${body.id}`);
    } catch {
      setError("Could not reach the presentation service. Try again.");
    }
  }

  async function createTemplate(template: (typeof DECK_TEMPLATES)[number]) {
    setError("");
    setCreating(template.title);
    try {
      const response = await fetch("/api/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: template.prompt, count: 6, tone: "Professional", theme: template.theme, stage: "ready" }),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error || `Could not create ${template.title}.`);
        return;
      }
      router.push(`/slides/${body.id}`);
    } catch {
      setError(`Could not create ${template.title}. Try again.`);
    } finally {
      setCreating("");
    }
  }

  return (
    <div className="pb-10">
      <StudioHero scene="slides" title="What should the deck be about?" subtitle="Type a topic. A connected model researches it and writes the slides, notes, and art. Without a key you still get the full deck, and unknown numbers stay marked.">
      <form onSubmit={(event) => { event.preventDefault(); void draft(); }}>
        <Composer className="p-3">
        <label className="sr-only" htmlFor="slide-prompt">Presentation</label>
        <ComposerField id="slide-prompt" value={text} onChange={(event) => setText(event.target.value)} placeholder="How monkeys live in the forest" />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setMore((value) => !value)}>{more ? "Hide options" : "Options"}</Button>
          {more ? (
            <>
              <Select label="Slide count" shape="pill" value={String(count)} onValueChange={(value) => setCount(Number(value))} options={[8, 10, 12].map((n) => ({ value: String(n), label: String(n) }))} />
              <Select label="Tone" shape="pill" value={tone} onValueChange={setTone} options={["Professional", "Warm", "Direct", "Playful"].map((item) => ({ value: item, label: item }))} />
              <Select label="Size" shape="pill" value={size} onValueChange={setSize} options={["Standard", "Compact"].map((item) => ({ value: item, label: item }))} />
              <Select label="Theme" shape="pill" value={theme} onValueChange={setTheme} options={[{ value: "auto", label: "Auto" }, ...Object.entries(ENGINE_THEMES).map(([id, item]) => ({ value: id, label: item.label }))]} />
              <Button type="button" size="sm" variant="secondary" onClick={() => void fetch("/api/decks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: text || "Untitled topic", count, tone, theme: theme === "auto" ? undefined : theme, size, stage: "plan" }) }).then(async (response) => { const body = await response.json(); if (response.ok) router.push(`/slides/${body.id}`); else setError(body.error || "Could not open the outline."); })}>Review the outline first</Button>
              <label className="text-sm">Import
                <input aria-label="Import a deck or spreadsheet" type="file" accept=".pptx,.pdf,.xlsx" className="ml-2 max-w-48 text-xs" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setPendingFile(file);
                  const form = new FormData();
                  form.set("file", file);
                  void fetch("/api/decks/import", { method: "POST", body: form }).then(async (response) => {
                    const body = await response.json();
                    if (!response.ok) { setError(body.error || "Could not import that file."); return; }
                    if (body.sheets && !body.id) { setSheets(body.sheets); return; }
                    if (body.id) router.push(`/slides/${body.id}`);
                  });
                }} />
              </label>
              {sheets.length && pendingFile ? (
                <label className="text-sm">Sheet
                  <select aria-label="Spreadsheet sheet" className="ml-2 h-10 rounded-full border border-line px-3" defaultValue="" onChange={(event) => {
                    if (!event.target.value || !pendingFile) return;
                    const form = new FormData();
                    form.set("file", pendingFile);
                    form.set("sheet", event.target.value);
                    void fetch("/api/decks/import", { method: "POST", body: form }).then(async (response) => {
                      const body = await response.json();
                      if (body.id) router.push(`/slides/${body.id}`);
                      else setError(body.error || "Could not import that sheet.");
                    });
                  }}>
                    <option value="">Choose a sheet</option>
                    {sheets.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </label>
              ) : null}
              <Button type="button" size="sm" variant="secondary" onClick={() => void fetch("/api/brand", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Studio", colors: { bg: "#f4efe6", ink: "#1c1915", accent: "#0f6b4c" }, fonts: { display: "Fraunces", body: "Source Sans 3" } }) }).then(async (response) => { if (!response.ok) setError("Could not save the brand."); })}>Save brand kit</Button>
            </>
          ) : null}
          <Button type="submit" size="sm" className="ml-auto">Make the deck</Button>
        </div>
        </Composer>
      </form>
      </StudioHero>
      {error ? <p className="mt-3 text-center text-sm text-danger" role="alert">{error}</p> : null}
      <p className="mt-3 text-center text-sm text-muted">Ten slides, with notes and a picture or diagram on each. Open Options only if you want fewer.</p>
      <div className="mx-auto mt-8 max-w-5xl px-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={tab === "templates" ? "default" : "secondary"} onClick={() => setTab("templates")}>Templates</Button>
          <Button size="sm" variant={tab === "decks" ? "default" : "secondary"} onClick={() => setTab("decks")}>My decks</Button>
          <input aria-label="Search templates" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="ml-auto h-10 rounded-full border border-line bg-surface px-3 text-sm outline-none focus:outline-none" />
        </div>
        {tab === "templates" ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">
            {templatePreviews.filter((item) => item.title.toLowerCase().includes(query.toLowerCase())).map((item) => (
              <li key={item.title}>
                <button type="button" disabled={Boolean(creating)} className="w-full overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface text-left disabled:opacity-70" onClick={() => void createTemplate(item)}>
                  <div className="p-2"><SlideRenderer slide={item.preview.slides[0]} themeId={item.preview.theme} animated={false} /></div>
                  <span className="block px-3 pb-3 font-medium">{creating === item.title ? "Creating…" : item.title}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">
            {decks.filter((item) => item.title.toLowerCase().includes(query.toLowerCase())).map((item) => (
              <li key={item.id}><a className="block h-28 rounded-[var(--radius-card)] border border-line bg-surface p-4" href={`/slides/${item.id}`}>{item.title}</a></li>
            ))}
            {!decks.length ? <li className="text-sm text-muted">No decks yet.</li> : null}
          </ul>
        )}
      </div>
    </div>
  );
}

export function OutlineEditor({ id, title, prompt, initial }: { id: string; title: string; prompt: string; initial: SlideOutline[] }) {
  const router = useRouter();
  const [slides, setSlides] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [building, setBuilding] = useState(false);
  const [surface, setSurface] = useState<"canvas" | "outline">("canvas");
  const [log, setLog] = useState<string[]>([]);

  function move(index: number, dir: -1 | 1) {
    const next = [...slides];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setSlides(next);
  }

  async function saveOutline(next = slides) {
    await fetch(`/api/decks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outline: next }) });
  }

  async function build() {
    setBuilding(true);
    await saveOutline();
    const response = await fetch(`/api/decks/${id}/build`, { method: "POST" });
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";
      for (const chunk of chunks) {
        const line = chunk.split("\n").find((item) => item.startsWith("data:"));
        if (!line) continue;
        const event = JSON.parse(line.slice(5)) as { type?: string; title?: string; status?: string };
        if (event.type === "slide") setLog((current) => [...current, `${event.status === "notes" ? "Adding speaker note" : "Ready"} · ${event.title}`]);
        if (event.type === "exporting") setLog((current) => [...current, "Exporting the deck"]);
      }
    }
    setBuilding(false);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-medium">Outline · {slides.length} slides</h1>
        <button type="button" className="h-10 rounded-full bg-sidebar px-3 text-sm" onClick={() => router.push("/slides")}>Cancel</button>
      </div>
      <article className="mt-4 rounded-[24px] border border-line bg-surface p-4">
        <h2 className="text-sm text-muted">Your prompt</h2>
        <p>{prompt}</p>
      </article>
      <div className="mt-4 flex gap-2"><button type="button" className="h-10 rounded-full bg-sidebar px-3" onClick={() => setSurface("canvas")}>Canvas</button><button type="button" className="h-10 rounded-full bg-sidebar px-3" onClick={() => setSurface("outline")}>Outline</button></div>
      {surface === "canvas" ? <div className="mt-4"><SlideCanvas slides={slides} onChange={setSlides} /></div> : null}
      <ol className={`mt-4 space-y-3 ${surface === "canvas" ? "hidden" : ""}`}>
        {slides.map((slide, index) => (
          <li key={slide.id} className="rounded-[20px] border border-line bg-surface p-4" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", String(index))} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { const from = Number(event.dataTransfer.getData("text/plain")); move(from, index > from ? 1 : -1); }}>
            {editing === slide.id ? (
              <div>
                <textarea aria-label="Slide markdown" value={draft} onChange={(event) => setDraft(event.target.value)} className="min-h-28 w-full rounded-xl border border-line p-2" />
                <div className="mt-2 flex gap-2">
                  <button type="button" className="h-10 rounded-full bg-sidebar px-3" onClick={() => setEditing(null)}>Cancel</button>
                  <button type="button" className="h-10 rounded-full bg-ink px-3 text-white" onClick={() => { const parsed = parseSlideMarkdown(draft, slide.id, slide.notes || speakerNote(slide, prompt)); const next = slides.map((item) => item.id === slide.id ? parsed : item); setSlides(next); setEditing(null); void saveOutline(next); }}>Save</button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-medium">{slide.title}</h2>
                  <span className="flex gap-1">
                    <button type="button" aria-label="Move up" className="h-9 rounded-lg bg-sidebar px-2" onClick={() => move(index, -1)}>Up</button>
                    <button type="button" aria-label="Move down" className="h-9 rounded-lg bg-sidebar px-2" onClick={() => move(index, 1)}>Down</button>
                    <button type="button" className="h-9 rounded-lg bg-sidebar px-2" onClick={() => { setEditing(slide.id); setDraft(slideMarkdown(slide)); }}>Edit</button>
                  </span>
                </div>
                <ul className="mt-2 list-disc pl-5 text-sm text-muted">{slide.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
                <div className="mt-2 flex gap-2 text-xs">
                  <button type="button" className="underline" onClick={() => { const next = slides.map((item) => item.id === slide.id ? { ...item, title: item.title, bullets: item.bullets.map((b) => b.replace(/\s+/g, " ")) } : item); setSlides(next); }}>Bold title via markdown when you edit</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      {building ? <ol className="mt-4 space-y-1 text-sm">{log.map((line) => <li key={line}>{line}</li>)}</ol> : null}
      <div className="sticky bottom-4 mt-6 flex justify-end gap-2">
        <button type="button" className="h-12 rounded-full bg-sidebar px-4" onClick={() => document.documentElement.requestFullscreen?.()}>Present</button>
        <a className="inline-flex h-12 items-center rounded-full bg-sidebar px-4" href={`/api/decks/${id}/pdf`}>PDF</a>
        <a className="inline-flex h-12 items-center rounded-full bg-sidebar px-4" href={`/api/decks/${id}/pptx`}>PPTX</a>
        <button type="button" className="h-12 rounded-full bg-ink px-5 text-white" onClick={() => void build()}>Generate deck</button>
      </div>
      <p className="sr-only">{title}</p>
    </div>
  );
}
