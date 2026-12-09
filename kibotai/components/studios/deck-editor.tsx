"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, List, Paintbrush } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/bits";
import { Select } from "@/components/ui/select";
import { SLIDE_THEMES, elementsFromOutline, normalizeElement, speakerNote, type CanvasElement, type ChartKind, type ShapeKind, type SlideOutline, type SlideThemeName } from "@/lib/slides/outline";
import { applySlidePatch, parseSlideTag, planSlideEdit, type SlidePatch } from "@/lib/slides/patch";
import { ENGINE_THEMES } from "@/lib/slides/engine/themes";
import { isNewDeckRequest } from "@/lib/slides/engine/pipeline";
import { isLayout, type LayoutId } from "@/lib/slides/engine/types";
import { SlideRenderer } from "@/components/slides/slide-renderer";
import { FileCard } from "@/components/chat/file-card";

const RIBBON = ["Home", "Insert", "Design", "Transitions", "Animations", "Slide Show", "Review", "View"] as const;
type Ribbon = (typeof RIBBON)[number];
type ViewMode = "normal" | "outline" | "sorter" | "notes";

const SHAPES: ShapeKind[] = ["rect", "ellipse", "triangle", "arrow", "callout", "line"];
const CHARTS: ChartKind[] = ["bar", "line", "pie", "area", "scatter"];

export function DeckEditor({ id, title, prompt, initial, initialTheme, initialSize }: { id: string; title: string; prompt: string; initial: SlideOutline[]; initialTheme: string; initialSize: string }) {
  const router = useRouter();
  const board = useRef<HTMLDivElement>(null);
  const slidesRef = useRef(initial);
  const [slides, setSlides] = useState(initial);
  const [past, setPast] = useState<SlideOutline[][]>([]);
  const [future, setFuture] = useState<SlideOutline[][]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [ribbon, setRibbon] = useState<Ribbon>("Home");
  const [view, setView] = useState<ViewMode>("normal");
  const [theme, setTheme] = useState(initialTheme);
  const [size, setSize] = useState(initialSize === "Compact" ? "4:3" : "16:9");
  const [zoom, setZoom] = useState(100);
  const [grid, setGrid] = useState(false);
  const [guides, setGuides] = useState(false);
  const [rulers, setRulers] = useState(false);
  const [present, setPresent] = useState<number | null>(null);
  const [pen, setPen] = useState(false);
  const [laser, setLaser] = useState(false);
  const [ink, setInk] = useState<{ x: number; y: number }[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [chat, setChat] = useState("");
  const [proposal, setProposal] = useState<{ plan: string; patch: SlidePatch } | null>(null);
  const [saved, setSaved] = useState("Saved");
  const [made, setMade] = useState<{ name: string; href: string } | null>(null);
  const [versions, setVersions] = useState<string[]>([]);
  const painter = useRef<CanvasElement | null>(null);
  const clip = useRef<CanvasElement | null>(null);
  const slide = slides[index];
  const themeTokens = SLIDE_THEMES[(theme as SlideThemeName) in SLIDE_THEMES ? (theme as SlideThemeName) : "None"];
  const elements = slide ? elementsFromOutline(slide) : [];
  const current = elements.find((element) => element.id === selected[0]) ?? null;
  slidesRef.current = slides;

  function commit(next: SlideOutline[]) {
    setPast((stack) => [...stack.slice(-40), slidesRef.current]);
    setFuture([]);
    setSlides(next);
  }

  function undo() {
    setPast((stack) => {
      const previous = stack.at(-1);
      if (!previous) return stack;
      setFuture((ahead) => [slidesRef.current, ...ahead]);
      setSlides(previous);
      return stack.slice(0, -1);
    });
  }

  function redo() {
    setFuture((ahead) => {
      const next = ahead[0];
      if (!next) return ahead;
      setPast((stack) => [...stack, slidesRef.current]);
      setSlides(next);
      return ahead.slice(1);
    });
  }

  function mutate(recipe: (list: CanvasElement[], slide: SlideOutline) => CanvasElement[]) {
    if (!slide) return;
    const list = recipe(elementsFromOutline(slide), slide);
    commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, elements: list, title: list.find((element) => element.id.endsWith("_title"))?.text || item.title, bullets: item.bullets.length ? item.bullets : [" "] } : item));
  }

  function patchSelected(patch: Partial<CanvasElement>) {
    mutate((list) => list.map((element) => selected.includes(element.id) ? { ...element, ...patch } : element));
  }

  function add(partial: Partial<CanvasElement> & Pick<CanvasElement, "kind">) {
    const element = normalizeElement({ id: crypto.randomUUID(), x: 18, y: 24, ...partial });
    mutate((list) => [...list, element]);
    setSelected([element.id]);
  }

  function duplicateSlide() {
    if (!slide) return;
    const copy = { ...structuredClone(slide), id: crypto.randomUUID(), title: `${slide.title} copy` };
    const next = [...slides];
    next.splice(index + 1, 0, copy);
    commit(next);
    setIndex(index + 1);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSaved("Saving…");
      void fetch(`/api/decks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outline: slides, theme, size: size === "4:3" ? "Compact" : "Standard" }) }).then(() => setSaved("Saved"));
      const key = `kibotai-deck-${id}`;
      const history = JSON.parse(localStorage.getItem(key) || "[]") as string[];
      const snap = JSON.stringify(slides);
      const next = [snap, ...history.filter((item) => item !== snap)].slice(0, 8);
      localStorage.setItem(key, JSON.stringify(next));
      setVersions(next);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [id, size, slides, theme]);

  useEffect(() => {
    if (present === null) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPresent(null);
      if (event.key === "ArrowRight") setPresent((value) => value === null ? value : Math.min(slides.length - 1, value + 1));
      if (event.key === "ArrowLeft") setPresent((value) => value === null ? value : Math.max(0, value - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => { window.clearInterval(timer); window.removeEventListener("keydown", onKey); };
  }, [present, slides.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target?.closest("input, textarea"));
      const meta = event.metaKey || event.ctrlKey;
      if (typing && !(meta && ["z", "y"].includes(event.key.toLowerCase()))) return;
      if (meta && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      if (meta && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
      if (meta && event.key.toLowerCase() === "d") { event.preventDefault(); duplicateSlide(); }
      if (!meta && event.key === "Delete") mutate((list) => list.filter((element) => !selected.includes(element.id)));
      if (!meta && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) && selected.length) {
        event.preventDefault();
        const dx = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
        const dy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        patchSelected({ x: Math.max(0, (current?.x ?? 0) + dx), y: Math.max(0, (current?.y ?? 0) + dy) });
      }
      if (meta && event.key.toLowerCase() === "c" && current) clip.current = current;
      if (meta && event.key.toLowerCase() === "v" && clip.current) add({ ...clip.current, kind: clip.current.kind, x: clip.current.x + 4, y: clip.current.y + 4 });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function ask() {
    const tag = parseSlideTag(chat);
    if (isNewDeckRequest(chat) && !tag) {
      setSaved("Creating a new deck…");
      const response = await fetch("/api/decks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: chat }) });
      const body = await response.json();
      if (response.ok && body.id) {
        setMade({ name: body.title || "New deck", href: `/slides/${body.id}` });
        setSaved("Saved");
      }
      return;
    }
    const target = slides[tag?.index ?? index];
    if (!target) return;
    setProposal(planSlideEdit(target, chat));
  }

  function toEngine(item: SlideOutline, itemIndex: number): ComponentProps<typeof SlideRenderer>["slide"] {
    const layout: LayoutId = item.layout && isLayout(item.layout) ? item.layout : itemIndex === 0 ? "title" : "bullets";
    return {
      id: item.id,
      layout,
      kicker: item.kicker || "",
      title: item.title,
      bullets: item.bullets,
      notes: item.notes,
      icon: item.icon || "Sparkles",
      icons: item.icons,
      chart: item.chart,
      kpis: item.kpis,
      image: item.image,
      table: item.table,
      steps: item.steps,
      quote: item.quote,
      attribution: item.attribution,
      cards: item.cards,
      comparison: item.comparison,
      frames: item.frames,
    };
  }

  function accept() {
    if (!proposal) return;
    commit(applySlidePatch(slides, proposal.patch));
    setProposal(null);
  }

  function png() {
    const node = board.current;
    if (!node) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = size === "4:3" ? 960 : 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = `#${slide?.background || themeTokens.bg}`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const element of elements) {
      ctx.fillStyle = `#${element.color || themeTokens.ink}`;
      ctx.font = `${element.bold ? "700" : "400"} ${element.fontSize}px ${element.fontFamily}`;
      ctx.fillText(element.text || element.kind, (element.x / 100) * canvas.width, (element.y / 100) * canvas.height + element.fontSize);
    }
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${title || "slide"}-${index + 1}.png`;
    link.click();
  }

  async function importPptx(file: File) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const names = Object.keys(zip.files).filter((name) => /ppt\/slides\/slide\d+\.xml$/.test(name)).sort();
    const imported: SlideOutline[] = [];
    for (const [slideIndex, name] of names.entries()) {
      const xml = await zip.files[name].async("string");
      const texts = [...xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((match) => match[1]).filter(Boolean);
      imported.push({ id: crypto.randomUUID(), title: texts[0] || `Imported ${slideIndex + 1}`, bullets: texts.slice(1, 6).length ? texts.slice(1, 6) : ["Imported text"], notes: "" });
    }
    if (imported.length) commit(imported);
  }

  if (!slide) return null;

  return (
    <div className="flex h-[calc(100dvh-0px)] min-h-0 flex-col bg-background">
      <header className="flex items-center gap-3 border-b border-line px-3 py-2">
        <Button variant="ghost" size="sm" onClick={() => router.push("/slides")}>Back</Button>
        <h1 className="truncate text-sm font-medium">{title}</h1>
        <span className="text-xs text-muted">{saved}</span>
        <span className="ml-auto flex gap-1">
          <Button size="sm" variant="secondary" onClick={undo}>Undo</Button>
          <Button size="sm" variant="secondary" onClick={redo}>Redo</Button>
          <a className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" href={`/api/decks/${id}/pptx`}>PPTX</a>
          <a className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" href={`/api/decks/${id}/pdf`}>PDF</a>
          <Button size="sm" variant="secondary" onClick={png}>PNG</Button>
        </span>
      </header>
      <div className="flex gap-1 border-b border-line px-2" role="tablist" aria-label="Ribbon">
        {RIBBON.map((item) => <button key={item} type="button" role="tab" aria-selected={ribbon === item} className={`h-9 px-3 text-sm ${ribbon === item ? "border-b-2 border-ink font-medium" : "text-muted"}`} onClick={() => setRibbon(item)}>{item}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-2">
        {ribbon === "Home" && <>
          <div className="flex flex-col gap-1 border-r border-line pr-2">
            <span className="text-[10px] uppercase tracking-wide text-muted">Font</span>
            <div className="flex gap-1">
              <Select label="Font family" shape="pill" value={current?.fontFamily || "Inter"} onValueChange={(value) => patchSelected({ fontFamily: value })} options={["Inter", "Georgia", "Calibri", "Aptos", "Cambria"].map((item) => ({ value: item, label: item }))} />
              <Select label="Font size" shape="pill" value={String(current?.fontSize || 18)} onValueChange={(value) => patchSelected({ fontSize: Number(value) })} options={[14, 18, 24, 32, 44, 60].map((item) => ({ value: String(item), label: String(item) }))} />
            </div>
          </div>
          <div className="flex flex-col gap-1 border-r border-line pr-2">
            <span className="text-[10px] uppercase tracking-wide text-muted">Paragraph</span>
            <div className="flex gap-1">
              <Button size="icon" variant="secondary" aria-label="Bold" onClick={() => current && patchSelected({ bold: !current.bold })} aria-pressed={current?.bold}><Bold className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Italic" onClick={() => current && patchSelected({ italic: !current.italic })}><Italic className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Underline" onClick={() => current && patchSelected({ underline: !current.underline })}><Underline className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Strikethrough" onClick={() => current && patchSelected({ strike: !current.strike })}><Strikethrough className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Bullets" onClick={() => current && patchSelected({ bullet: !current.bullet })}><List className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Align left" onClick={() => patchSelected({ align: "left" })}><AlignLeft className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Align center" onClick={() => patchSelected({ align: "center" })}><AlignCenter className="h-4 w-4" /></Button>
              <Button size="icon" variant="secondary" aria-label="Align right" onClick={() => patchSelected({ align: "right" })}><AlignRight className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex flex-col gap-1 border-r border-line pr-2">
            <span className="text-[10px] uppercase tracking-wide text-muted">Drawing</span>
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => add({ kind: "shape", shape: "rect", text: "", fill: "F59E0B", w: 18, h: 14 })}>Shape</Button>
              <Button size="sm" variant="secondary" onClick={() => { if (current) painter.current = current; }}>Copy format</Button>
              <Button size="icon" variant="secondary" aria-label="Paint format" onClick={() => current && painter.current && patchSelected({ bold: painter.current.bold, italic: painter.current.italic, color: painter.current.color, fontSize: painter.current.fontSize, fontFamily: painter.current.fontFamily })}><Paintbrush className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wide text-muted">Arrange</span>
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => { const blank: SlideOutline = { id: crypto.randomUUID(), title: "New slide", bullets: ["Add a point."], notes: "" }; const next = [...slides]; next.splice(index + 1, 0, blank); commit(next); setIndex(index + 1); }}>New</Button>
              <Button size="sm" variant="secondary" onClick={duplicateSlide}>Duplicate</Button>
              <Button size="sm" variant="secondary" onClick={() => commit(slides.filter((_, itemIndex) => itemIndex !== index).length ? slides.filter((_, itemIndex) => itemIndex !== index) : slides)}>Delete</Button>
            </div>
          </div>
          <TextInput aria-label="Find" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Find" className="h-9 w-28" />
          <TextInput aria-label="Replace" value={replace} onChange={(event) => setReplace(event.target.value)} placeholder="Replace" className="h-9 w-28" />
          <Button size="sm" onClick={() => commit(slides.map((item) => ({ ...item, title: item.title.split(find).join(replace), bullets: item.bullets.map((bullet) => bullet.split(find).join(replace)), elements: elementsFromOutline(item).map((element) => ({ ...element, text: find ? element.text.split(find).join(replace) : element.text })) })))}>Replace all</Button>
        </>}
        {ribbon === "Insert" && <>
          <Button size="sm" variant="secondary" onClick={() => add({ kind: "text", text: "Text box", w: 36, h: 12 })}>Text box</Button>
          <label className="inline-flex h-9 cursor-pointer items-center rounded-full bg-sidebar px-3 text-sm">Image<input aria-label="Upload image" type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => add({ kind: "image", image: String(reader.result), text: file.name, w: 30, h: 22 }); reader.readAsDataURL(file); }} /></label>
          {SHAPES.map((shape) => <Button key={shape} size="sm" variant="secondary" onClick={() => add({ kind: "shape", shape, text: shape, fill: "F59E0B", w: 18, h: 14 })}>{shape}</Button>)}
          {CHARTS.map((chart) => <Button key={chart} size="sm" variant="secondary" onClick={() => add({ kind: "chart", chart, values: [4, 7, 5, 6], text: chart, w: 32, h: 24 })}>{chart}</Button>)}
          <Button size="sm" variant="secondary" onClick={() => add({ kind: "table", rows: [["Item", "Count"], ["Linen", "12"]], w: 36, h: 20, text: "Table" })}>Table</Button>
          <Button size="sm" variant="secondary" onClick={() => add({ kind: "icon", text: "★", fontSize: 28, w: 10, h: 12 })}>Icon</Button>
          <Button size="sm" variant="secondary" onClick={() => add({ kind: "text", text: "E = mc²", w: 24, h: 10 })}>Equation</Button>
          <Button size="sm" variant="secondary" onClick={() => commit(slides.map((item) => ({ ...item, notes: item.notes || speakerNote(item, prompt) })))}>Speaker notes</Button>
          <Button size="sm" variant="secondary" onClick={() => mutate((list) => list.map((element, elementIndex) => ({ ...element, x: 8, y: 8 + elementIndex * 14, w: 80 })))}>Auto layout</Button>
          <Button size="sm" variant="secondary" onClick={() => mutate((list) => [...list, normalizeElement({ id: crypto.randomUUID(), kind: "text", x: 80, y: 90, w: 16, h: 6, text: String(index + 1), fontSize: 12 })])}>Slide number</Button>
          <label className="text-sm">Import pptx<input aria-label="Import pptx" type="file" accept=".pptx" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importPptx(file); }} /></label>
        </>}
        {ribbon === "Design" && <>
          {Object.keys(ENGINE_THEMES).map((name) => <Button key={name} size="sm" variant={theme === name ? "default" : "secondary"} onClick={() => setTheme(name)}>{name}</Button>)}
          {Object.keys(SLIDE_THEMES).map((name) => <Button key={name} size="sm" variant={theme === name ? "default" : "secondary"} onClick={() => setTheme(name)}>{name}</Button>)}
          <Button size="sm" variant={size === "16:9" ? "default" : "secondary"} onClick={() => setSize("16:9")}>16:9</Button>
          <Button size="sm" variant={size === "4:3" ? "default" : "secondary"} onClick={() => setSize("4:3")}>4:3</Button>
          <TextInput aria-label="Background" value={slide.background ?? ""} onChange={(event) => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, background: event.target.value.replace("#", "") } : item))} placeholder="Background hex" className="h-9 w-32" />
        </>}
        {ribbon === "Transitions" && ["none", "fade", "push", "wipe"].map((name) => <Button key={name} size="sm" variant={slide.transition === name ? "default" : "secondary"} onClick={() => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, transition: name } : item))}>{name}</Button>)}
        {ribbon === "Animations" && <>
          {["none", "fade", "fly", "wipe"].map((name) => <Button key={name} size="sm" variant="secondary" onClick={() => patchSelected({ animation: name })}>{name}</Button>)}
          <ol className="flex gap-2 text-xs">{elements.filter((element) => element.animation && element.animation !== "none").map((element, order) => <li key={element.id}>{order + 1}. {element.text || element.kind}</li>)}</ol>
        </>}
        {ribbon === "Slide Show" && <>
          <Button size="sm" onClick={() => { setPresent(0); setSeconds(0); }}>From start</Button>
          <Button size="sm" variant="secondary" onClick={() => { setPresent(index); setSeconds(0); }}>From current</Button>
          <Button size="sm" variant={laser ? "default" : "secondary"} onClick={() => setLaser((value) => !value)}>Laser</Button>
          <Button size="sm" variant={pen ? "default" : "secondary"} onClick={() => setPen((value) => !value)}>Pen</Button>
        </>}
        {ribbon === "Review" && <>
          <Button size="sm" variant="secondary" onClick={() => { const note = window.prompt("Comment"); if (!note) return; commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, comments: [...(item.comments ?? []), note] } : item)); }}>Comment</Button>
          <span className="text-xs text-muted">{(slide.comments ?? []).join(" · ") || "No comments"}</span>
          <span className="text-xs">Spellcheck is on in the canvas text.</span>
        </>}
        {ribbon === "View" && <>
          {(["normal", "outline", "sorter", "notes"] as const).map((mode) => <Button key={mode} size="sm" variant={view === mode ? "default" : "secondary"} onClick={() => setView(mode)}>{mode}</Button>)}
          <Button size="sm" variant={grid ? "default" : "secondary"} onClick={() => setGrid((value) => !value)}>Grid</Button>
          <Button size="sm" variant={guides ? "default" : "secondary"} onClick={() => setGuides((value) => !value)}>Guides</Button>
          <Button size="sm" variant={rulers ? "default" : "secondary"} onClick={() => setRulers((value) => !value)}>Rulers</Button>
          <label className="text-xs">Zoom <input aria-label="Zoom" type="range" min={60} max={140} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
        </>}
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[160px_1fr_280px]">
        <ol className="space-y-2 overflow-auto border-r border-line p-2">
          {slides.map((item, itemIndex) => (
            <li key={item.id}>
              <button type="button" className={`w-full overflow-hidden rounded-xl border p-1 text-left text-xs ${itemIndex === index ? "border-ink" : "border-line"} ${item.hidden ? "opacity-40" : ""}`} onClick={() => setIndex(itemIndex)}>
                <SlideRenderer slide={toEngine(item, itemIndex)} themeId={theme} width={140} />
                <span className="line-clamp-2 px-1 py-1">{itemIndex + 1}. {item.title}</span>
              </button>
            </li>
          ))}
          {versions.length > 1 ? <li className="pt-2 text-xs text-muted">Versions<button type="button" className="mt-1 block underline" onClick={() => commit(JSON.parse(versions[1]) as SlideOutline[])}>Restore previous</button></li> : null}
        </ol>
        <div className="overflow-auto p-4">
          {rulers ? <p className="mb-1 text-[10px] text-muted">0 — 25 — 50 — 75 — 100</p> : null}
          {view === "outline" ? <ol className="space-y-2">{slides.map((item) => <li key={item.id}><TextInput aria-label={`Title ${item.title}`} value={item.title} onChange={(event) => commit(slides.map((slideItem) => slideItem.id === item.id ? { ...slideItem, title: event.target.value } : slideItem))} /></li>)}</ol> : null}
          {view === "sorter" ? <div className="grid grid-cols-3 gap-2">{slides.map((item, itemIndex) => <button type="button" key={item.id} className="aspect-video rounded-xl border border-line p-2 text-left text-xs" onClick={() => { setIndex(itemIndex); setView("normal"); }}>{item.title}</button>)}</div> : null}
          {view !== "outline" && view !== "sorter" ? (
            <div ref={board} className={`relative mx-auto max-w-4xl overflow-hidden rounded-2xl border border-line ${grid ? "" : ""}`} style={{ width: `${zoom}%` }} onPointerDown={(event) => { if (event.target === event.currentTarget) setSelected([]); }}>
              <SlideRenderer
                slide={toEngine(slide, index)}
                themeId={theme}
                width={Math.min(960, 880 * (zoom / 100))}
                animate
                editable
                onChange={(patch) => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch, title: patch.title || item.title, bullets: patch.bullets || item.bullets } : item))}
                onFrame={(key, frame) => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, frames: { ...(item.frames || {}), [key]: frame } } : item))}
              />
              {grid ? <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(to right, rgba(0,0,0,.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,.08) 1px, transparent 1px)", backgroundSize: "8% 8%" }} /> : null}
              {guides ? <div className="pointer-events-none absolute left-1/2 top-0 h-full w-px bg-emerald/40" /> : null}
              {(slide.elements ?? []).map((element) => (
                <button key={element.id} type="button" aria-label={element.text || element.kind} spellCheck className={`absolute overflow-hidden border text-left ${selected.includes(element.id) ? "border-ink" : "border-transparent"}`} style={{ left: `${element.x}%`, top: `${element.y}%`, width: `${element.w}%`, height: `${element.h}%`, color: `#${element.color}`, background: element.kind === "shape" ? `#${element.fill}` : element.highlight ? `#${element.highlight}` : "transparent", fontWeight: element.bold ? 700 : 400, fontStyle: element.italic ? "italic" : "normal", textDecoration: `${element.underline ? "underline" : ""} ${element.strike ? "line-through" : ""}`, textAlign: element.align, fontSize: element.fontSize * (zoom / 140), fontFamily: element.fontFamily, transform: `rotate(${element.rotation}deg)`, borderRadius: element.shape === "ellipse" ? "999px" : element.shape === "callout" ? "12px" : 0 }} onClick={(event) => { setSelected(event.shiftKey ? [...selected, element.id] : [element.id]); }} onPointerDown={(event) => {
                  const rect = board.current?.getBoundingClientRect();
                  if (!rect) return;
                  const startX = event.clientX;
                  const startY = event.clientY;
                  const origin = { x: element.x, y: element.y };
                  const move = (pointer: PointerEvent) => {
                    let x = origin.x + ((pointer.clientX - startX) / rect.width) * 100;
                    const y = origin.y + ((pointer.clientY - startY) / rect.height) * 100;
                    if (guides && Math.abs(x - 50) < 2) x = 50;
                    mutate((list) => list.map((item) => item.id === element.id ? { ...item, x, y } : item));
                  };
                  const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
                  window.addEventListener("pointermove", move);
                  window.addEventListener("pointerup", up);
                }}>
                  {element.kind === "image" && element.image ? <img src={element.image} alt="" className="h-full w-full object-cover" /> : element.kind === "chart" ? <span className="block h-full w-full bg-white/70 p-1 text-[10px]">{element.chart}: {element.values.join(", ")}</span> : element.kind === "table" ? <span className="block text-[10px]">{element.rows.map((row) => row.join(" | ")).join(" / ")}</span> : <span>{element.bullet ? "• " : ""}{element.text}</span>}
                </button>
              ))}
            </div>
          ) : null}
          {view === "notes" || view === "normal" ? <label className="mt-3 block text-sm">Speaker notes<TextInput aria-label="Speaker notes" value={slide.notes} onChange={(event) => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, notes: event.target.value } : item))} className="mt-1" /></label> : null}
        </div>
        <aside className="flex min-h-0 flex-col border-l border-line p-3">
          <label className="text-xs">Layout
            <select aria-label="Slide layout" className="mt-1 h-9 w-full rounded-full border border-line bg-surface px-3 text-sm" value={slide.layout || "bullets"} onChange={(event) => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, layout: event.target.value } : item))}>
              {["title", "section", "bullets", "split", "kpi", "chart", "timeline", "table", "close", "quote", "cards", "fullbleed", "process", "comparison"].map((layout) => <option key={layout} value={layout}>{layout}</option>)}
            </select>
          </label>
          {slide.chart ? <label className="mt-2 block text-xs">Chart values<input aria-label="Chart values" className="mt-1 h-9 w-full rounded-full border border-line px-3" value={slide.chart.values.join(", ")} onChange={(event) => { const values = event.target.value.split(",").map((part) => Number(part.trim())).filter((value) => Number.isFinite(value)); commit(slides.map((item, itemIndex) => itemIndex === index && item.chart ? { ...item, chart: { ...item.chart, values, placeholder: true, series: "[placeholder]" } } : item)); }} /></label> : null}
          <label className="mt-2 block text-xs">Replace image<input aria-label="Replace image" type="file" accept="image/*" className="mt-1 block text-xs" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => commit(slides.map((item, itemIndex) => itemIndex === index ? { ...item, image: { url: String(reader.result), alt: file.name, credit: "Uploaded in the editor" } } : item)); reader.readAsDataURL(file); }} /></label>
          <p className="mt-4 text-sm font-medium">Deck chat</p>
          <p className="text-xs text-muted">Tag a slide with @slide-1 or @slide-1/title. The plan edits that slide only.</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => setChat(`@slide-${index + 1} `)}>Tag in chat</Button>
          <textarea aria-label="Deck chat" value={chat} onChange={(event) => setChat(event.target.value)} className="mt-2 min-h-24 w-full rounded-[14px] border border-line p-2 text-sm" placeholder="@slide-1 rewrite the copy" />
          <Button size="sm" className="mt-2" onClick={ask}>Plan edit</Button>
          {made ? <FileCard name={made.name} href={made.href} mime="application/vnd.openxmlformats-officedocument.presentationml.presentation" /> : null}
          {proposal ? (
            <div className="mt-3 rounded-2xl border border-line p-3 text-sm">
              <p className="font-medium">Edit plan</p>
              <p className="mt-1 text-muted">{proposal.plan}</p>
              <p className="mt-2 text-xs">Before: {slide.title}</p>
              <p className="text-xs">After: {proposal.patch.title ?? slide.title}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <Button size="sm" onClick={accept}>Accept</Button>
                <Button size="sm" variant="secondary" onClick={() => setProposal(null)}>Reject</Button>
                <Button size="sm" variant="secondary" onClick={ask}>Try again</Button>
              </div>
            </div>
          ) : null}
        </aside>
      </div>
      {present !== null ? (
        <div className="fixed inset-0 z-50 grid bg-black text-white lg:grid-cols-[1fr_280px]" role="dialog" aria-label="Slide show">
          <div className="relative grid place-items-center" onPointerMove={(event) => { if (laser) setInk([{ x: event.clientX, y: event.clientY }]); if (pen) setInk((points) => [...points, { x: event.clientX, y: event.clientY }]); }}>
            <p className="max-w-3xl px-8 text-5xl font-bold">{slides[present]?.title}</p>
            {ink.map((point, pointIndex) => <span key={pointIndex} className="absolute h-2 w-2 rounded-full bg-red-400" style={{ left: point.x, top: point.y }} />)}
          </div>
          <aside className="bg-[#111] p-4">
            <p className="text-sm">Presenter · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
            <p className="mt-3 text-sm text-white/80">{slides[present]?.notes || "No notes."}</p>
            <Button size="sm" className="mt-4" onClick={() => setPresent(null)}>Exit</Button>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
