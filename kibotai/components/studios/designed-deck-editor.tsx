"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, LoaderCircle, Redo2, Send, Sparkles, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ENGINE_THEMES } from "@/lib/slides/engine/themes";
import { TRANSITIONS } from "@/lib/slides/motion";
import type { DeckMediaItem, DesignedDeck, SlideTextStyle } from "@/lib/slides/engine/types";
import { SlideRenderer } from "@/components/studios/slide-renderer";

const HISTORY_LIMIT = 50;

export function DesignedDeckEditor({
  id,
  title,
  prompt,
  initial,
}: {
  id: string;
  title: string;
  prompt: string;
  initial: DesignedDeck;
}) {
  const router = useRouter();
  const [deck, setDeck] = useState<DesignedDeck>({ ...initial, title });
  const deckRef = useRef(deck);
  const undoStack = useRef<DesignedDeck[]>([]);
  const redoStack = useRef<DesignedDeck[]>([]);
  const historyGroup = useRef<string | null>(null);
  const historyGroupTimer = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState<"saved" | "saving" | "error">("saved");
  const [sidePanelTab, setSidePanelTab] = useState<"assistant" | "edit">("assistant");
  const [assistantScope, setAssistantScope] = useState<"slide" | "deck">("slide");
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantMessages, setAssistantMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [assistantError, setAssistantError] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveRevision = useRef(0);
  const slide = deck.slides[index];

  function clearHistoryGroup() {
    if (historyGroupTimer.current !== null) window.clearTimeout(historyGroupTimer.current);
    historyGroupTimer.current = null;
    historyGroup.current = null;
  }

  function pushHistory(stack: DesignedDeck[], item: DesignedDeck) {
    if (stack.length === HISTORY_LIMIT) stack.shift();
    stack.push(item);
  }

  function commitDeck(update: DesignedDeck | ((current: DesignedDeck) => DesignedDeck), groupKey?: string) {
    const current = deckRef.current;
    const next = typeof update === "function" ? update(current) : update;
    if (next === current) return;

    if (!groupKey || historyGroup.current !== groupKey) pushHistory(undoStack.current, current);
    redoStack.current = [];
    clearHistoryGroup();
    if (groupKey) {
      historyGroup.current = groupKey;
      historyGroupTimer.current = window.setTimeout(() => {
        historyGroup.current = null;
        historyGroupTimer.current = null;
      }, 700);
    }

    deckRef.current = next;
    setDeck(next);
  }

  function undoDeck() {
    const previous = undoStack.current.pop();
    if (!previous) return;
    clearHistoryGroup();
    pushHistory(redoStack.current, deckRef.current);
    deckRef.current = previous;
    setDeck(previous);
  }

  function redoDeck() {
    const next = redoStack.current.pop();
    if (!next) return;
    clearHistoryGroup();
    pushHistory(undoStack.current, deckRef.current);
    deckRef.current = next;
    setDeck(next);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redoDeck();
        else undoDeck();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redoDeck();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const revision = ++saveRevision.current;
    const timer = window.setTimeout(() => {
      const request = saveQueue.current.catch(() => undefined).then(async () => {
        if (revision === saveRevision.current) setSaved("saving");
        const response = await fetch(`/api/decks/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: deck.title, theme: deck.theme, designed: deck }),
        });
        if (!response.ok) throw new Error("Deck save failed.");
        if (revision === saveRevision.current) setSaved("saved");
      }).catch(() => {
        if (revision === saveRevision.current) setSaved("error");
      });
      saveQueue.current = request;
    }, 500);
    return () => window.clearTimeout(timer);
  }, [deck, id]);

  function updateSlide(patch: Partial<DesignedDeck["slides"][number]>, groupKey?: string) {
    commitDeck((current) => ({
      ...current,
      slides: current.slides.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    }), groupKey);
  }

  function updateTextStyle(elementId: string, patch: Partial<SlideTextStyle>) {
    commitDeck((current) => ({
      ...current,
      slides: current.slides.map((item, itemIndex) => itemIndex === index
        ? { ...item, textStyles: { ...item.textStyles, [elementId]: { ...item.textStyles?.[elementId], ...patch } } }
        : item),
    }), `text-style:${index}:${elementId}`);
  }

  function updateMedia(mediaId: string, patch: Partial<DeckMediaItem>) {
    commitDeck((current) => ({
      ...current,
      slides: current.slides.map((item, itemIndex) => itemIndex === index
        ? { ...item, media: item.media?.map((media) => media.id === mediaId ? { ...media, ...patch } : media) }
        : item),
    }), `media:${index}:${mediaId}`);
  }

  async function addMediaFiles(files: FileList | File[]) {
    const targetIndex = index;
    const selectedFiles = Array.from(files);
    if (!selectedFiles.length || uploadingMedia) return;
    let mediaOffset = deck.slides[targetIndex]?.media?.length ?? 0;
    if (mediaOffset + selectedFiles.length > 20) {
      setMediaError("A slide can contain up to 20 photos or videos.");
      return;
    }
    setUploadingMedia(true);
    setMediaError("");
    try {
      for (const file of selectedFiles) {
        const formData = new FormData();
        formData.set("file", file);
        const response = await fetch(`/api/decks/${id}/media`, { method: "POST", body: formData });
        const body = await response.json() as { error?: string; id?: string; name?: string; kind?: "image" | "video" };
        if (!response.ok || !body.id || !body.name || !body.kind) {
          throw new Error(body.error || "Could not upload this photo or video.");
        }
        const item: DeckMediaItem = {
          id: body.id,
          name: body.name,
          kind: body.kind,
          x: Math.max(0, 680 + (mediaOffset % 4) * 48),
          y: Math.max(0, 320 + (mediaOffset % 4) * 48),
          width: 560,
          height: 315,
        };
        commitDeck((current) => ({
          ...current,
          slides: current.slides.map((slide, slideIndex) => slideIndex === targetIndex
            ? { ...slide, media: [...(slide.media ?? []), item] }
            : slide),
        }));
        setSelectedTextId(null);
        setSelectedMediaId(item.id);
        setSidePanelTab("edit");
        mediaOffset += 1;
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "Could not upload this photo or video.");
    } finally {
      setUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function updateCanvasText(elementId: string, text: string) {
    const bulletMatch = /^bullet-(\d)$/.exec(elementId);
    const kpiMatch = /^kpi-([0-2])-(label|value|note)$/.exec(elementId);
    const stepMatch = /^step-([0-2])-(label|text)$/.exec(elementId);
    const tableHeaderMatch = /^table-header-([0-4])$/.exec(elementId);
    const tableCellMatch = /^table-cell-(\d{1,2})-([0-4])$/.exec(elementId);
    commitDeck((current) => ({
      ...current,
      slides: current.slides.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        if (elementId === "title") return { ...item, title: text.slice(0, 75) };
        if (elementId === "kicker") return { ...item, kicker: text.slice(0, 80) };
        if (elementId === "image-credit" && item.image) return { ...item, image: { ...item.image, credit: text.slice(0, 160) } };
        if (elementId === "chart-series" && item.chart) return { ...item, chart: { ...item.chart, series: text.slice(0, 80) } };
        const chartLabelMatch = /^chart-label-([0-7])$/.exec(elementId);
        if (chartLabelMatch && item.chart) {
          const labelIndex = Number(chartLabelMatch[1]);
          return { ...item, chart: { ...item.chart, labels: item.chart.labels.map((label, index) => index === labelIndex ? text.slice(0, 32) : label) } };
        }
        if (bulletMatch) {
          const bulletIndex = Number(bulletMatch[1]);
          return { ...item, bullets: item.bullets.map((bullet, index) => index === bulletIndex ? text.slice(0, 120) : bullet) };
        }
        if (kpiMatch && item.kpis) {
          const [, rawIndex, field] = kpiMatch;
          const targetIndex = Number(rawIndex);
          return { ...item, kpis: item.kpis.map((kpi, index) => index === targetIndex ? { ...kpi, [field]: text.slice(0, 80) } : kpi) };
        }
        if (stepMatch && item.steps) {
          const [, rawIndex, field] = stepMatch;
          const targetIndex = Number(rawIndex);
          return { ...item, steps: item.steps.map((step, index) => index === targetIndex ? { ...step, [field]: text.slice(0, 120) } : step) };
        }
        if (tableHeaderMatch && item.table) {
          const column = Number(tableHeaderMatch[1]);
          return { ...item, table: { ...item.table, headers: item.table.headers.map((header, index) => index === column ? text.slice(0, 40) : header) } };
        }
        if (tableCellMatch && item.table) {
          const row = Number(tableCellMatch[1]);
          const column = Number(tableCellMatch[2]);
          return {
            ...item,
            table: {
              ...item.table,
              rows: item.table.rows.map((cells, rowIndex) => rowIndex === row
                ? cells.map((cell, cellIndex) => cellIndex === column ? text.slice(0, 48) : cell)
                : cells),
            },
          };
        }
        return item;
      }),
    }), `canvas-text:${index}:${elementId}`);
  }

  const selectedStyle = selectedTextId ? slide.textStyles?.[selectedTextId] : undefined;
  const selectedMedia = slide.media?.find((media) => media.id === selectedMediaId);
  const editorTheme = ENGINE_THEMES[deck.theme as keyof typeof ENGINE_THEMES] ?? ENGINE_THEMES.linen;
  const selectedDefaultColor = slide.layout === "close"
    ? editorTheme.card
    : selectedTextId === "title" || selectedTextId === "chart-series" || selectedTextId?.startsWith("step-") && selectedTextId.endsWith("-label")
      ? editorTheme.ink
      : selectedTextId?.startsWith("kpi-") && selectedTextId.endsWith("-value")
        ? editorTheme.accent
        : selectedTextId?.startsWith("table-header-")
          ? editorTheme.accent
          : selectedTextId?.startsWith("bullet-") && slide.emphasis?.includes(Number(selectedTextId.slice(7)))
            ? editorTheme.ink
            : selectedTextId === "kicker" || selectedTextId === "image-credit" || selectedTextId?.startsWith("chart-label-") || selectedTextId?.startsWith("kpi-") || selectedTextId?.startsWith("step-") || selectedTextId?.startsWith("table-") || selectedTextId?.startsWith("bullet-")
              ? editorTheme.muted
              : editorTheme.ink;
  const defaultSelectedFontSize = selectedTextId === "kicker"
    ? 22
    : selectedTextId === "title"
      ? slide.layout === "title" || slide.layout === "close" ? 112 : slide.layout === "section" ? 104 : slide.layout === "split" ? 78 : slide.layout === "chart" || slide.layout === "kpi" || slide.layout === "timeline" || slide.layout === "table" ? 70 : 74
      : selectedTextId?.startsWith("kpi-") ? selectedTextId.endsWith("-value") ? 48 : selectedTextId.endsWith("-label") ? 20 : 18
        : selectedTextId?.startsWith("step-") ? selectedTextId.endsWith("-label") ? 24 : 20
          : selectedTextId?.startsWith("table-") ? 20
            : selectedTextId === "chart-series" ? 24
              : selectedTextId?.startsWith("chart-label-") ? 18
                : selectedTextId === "image-credit" ? 20
              : slide.layout === "close" ? 36 : slide.layout === "title" ? 32 : slide.layout === "section" ? 34 : slide.layout === "split" ? 32 : slide.layout === "chart" || slide.layout === "kpi" || slide.layout === "timeline" || slide.layout === "table" ? 25 : 30;

  async function askAssistant(instruction: string, slideIndex?: number) {
    const requestText = instruction.trim();
    if (!requestText || assistantBusy) return;
    setAssistantBusy(true);
    setAssistantError("");
    setAssistantMessages((current) => [...current, { role: "user", content: requestText }]);
    setAssistantInput("");
    try {
      const response = await fetch(`/api/decks/${id}/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: requestText,
          slideIndex,
          history: assistantMessages.slice(-8),
          deck,
        }),
      });
      const body = await response.json() as { error?: string; reply?: string; deck?: DesignedDeck; model?: string };
      if (!response.ok) throw new Error(body.error || "The presentation assistant could not complete that request.");
      if (!body.deck || !body.reply) throw new Error("The presentation assistant returned an incomplete edit.");
      commitDeck(body.deck);
      setAssistantMessages((current) => [...current, { role: "assistant", content: body.reply! }]);
    } catch (error) {
      setAssistantError(error instanceof Error ? error.message : "The presentation assistant could not complete that request.");
      setAssistantMessages((current) => current.slice(0, -1));
      setAssistantInput(requestText);
    } finally {
      setAssistantBusy(false);
    }
  }

  if (!slide) return null;

  return (
    <main className="flex h-[100dvh] min-h-0 flex-col bg-background">
      <header className="flex min-h-14 items-center gap-3 border-b border-line px-4">
        <Button size="sm" variant="ghost" onClick={() => router.push("/slides")}>Back</Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Undo" title="Undo" disabled={!undoStack.current.length} onClick={undoDeck}>
          <Undo2 className="h-4 w-4" aria-hidden />
        </Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Redo" title="Redo" disabled={!redoStack.current.length} onClick={redoDeck}>
          <Redo2 className="h-4 w-4" aria-hidden />
        </Button>
        <input
          aria-label="Deck title"
          value={deck.title}
          onChange={(event) => commitDeck((current) => ({ ...current, title: event.target.value.slice(0, 75) }), "deck-title")}
          className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
        />
        <span className="inline-flex items-center gap-1 text-xs text-muted" role="status">
          {saved === "saving" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : saved === "saved" ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
          {saved === "saved" ? "Saved" : saved === "saving" ? "Saving" : "Save failed"}
        </span>
        <span className="rounded-full bg-sidebar px-2.5 py-1 text-xs font-medium capitalize">{deck.tier === "model" ? "Model" : deck.tier}</span>
        <a className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" href={`/api/decks/${id}/pptx`}>PPTX</a>
        <a className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" href={`/api/decks/${id}/pdf`}>PDF</a>
        <a className="inline-flex h-9 items-center rounded-full bg-sidebar px-3 text-sm" href={`/slides/${id}/present`}>Present</a>
      </header>

      <section className="flex min-h-0 flex-1 flex-col">
        <nav className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line px-4 py-2" aria-label="Design themes">
          <span className="mr-1 text-xs font-medium text-muted">Design</span>
          {Object.entries(ENGINE_THEMES).map(([id, theme]) => (
            <Button
              key={id}
              size="sm"
              variant={deck.theme === id ? "default" : "secondary"}
              aria-pressed={deck.theme === id}
              onClick={() => commitDeck((current) => ({ ...current, theme: id }))}
            >
              <span className="mr-1.5 inline-block h-3 w-3 rounded-full border border-black/10" style={{ background: theme.accent }} aria-hidden />
              {theme.label}
            </Button>
          ))}
          <div className="ml-2 flex items-center gap-1" role="group" aria-label="Transition">
            {TRANSITIONS.map((name) => (
              <Button key={name} size="sm" variant={(deck.motion || "fade") === name ? "default" : "secondary"} aria-pressed={(deck.motion || "fade") === name} onClick={() => commitDeck((current) => ({ ...current, motion: name }))}>{name}</Button>
            ))}
          </div>
          <p className="ml-auto hidden max-w-md truncate text-xs text-muted lg:block" title={prompt}>{prompt}</p>
        </nav>

        <div className="grid min-h-0 flex-1 grid-cols-[120px_minmax(0,1fr)] overflow-auto 2xl:grid-cols-[180px_minmax(0,1fr)_300px]">
          <ol
            className="block space-y-3 overflow-y-auto border-r border-line p-2"
            onDragOver={(event) => { if (event.dataTransfer.types.includes("text/slide")) event.preventDefault(); }}
            onDrop={(event) => {
              const from = Number(event.dataTransfer.getData("text/slide"));
              const target = Number((event.target as HTMLElement).closest("li")?.getAttribute("data-index"));
              if (!Number.isInteger(from) || !Number.isInteger(target) || from === target) return;
              commitDeck((current) => {
                const slides = [...current.slides];
                const [moved] = slides.splice(from, 1);
                slides.splice(target, 0, moved);
                return { ...current, slides };
              });
              setIndex(target);
            }}
          >
            {deck.slides.map((item, itemIndex) => (
              <li key={item.id} data-index={itemIndex}>
                <button
                  type="button"
                  aria-label={`Slide ${itemIndex + 1}: ${item.title}`}
                  aria-current={index === itemIndex ? "true" : undefined}
                  className={`w-full rounded-xl border p-1.5 text-left ${index === itemIndex ? "border-ink" : "border-line"}`}
                  onClick={() => { setIndex(itemIndex); setSelectedTextId(null); setEditingTextId(null); setSelectedMediaId(null); }}
                >
                  <SlideRenderer slide={item} themeId={deck.theme} design={deck.design} animated={false} />
                  <span className="mt-1 block truncate px-1 text-xs">{itemIndex + 1}. {item.title}</span>
                </button>
                {index === itemIndex ? (
                  <div className="mt-1 flex gap-1">
                    <button type="button" className="text-[10px] underline" onClick={() => commitDeck((current) => {
                      const slides = [...current.slides];
                      const copy = { ...slides[itemIndex], id: `${slides[itemIndex].id}-copy` };
                      slides.splice(itemIndex + 1, 0, copy);
                      return { ...current, slides };
                    })}>Duplicate</button>
                    <button type="button" className="text-[10px] underline" disabled={deck.slides.length <= 1} onClick={() => { commitDeck((current) => ({ ...current, slides: current.slides.filter((_, i) => i !== itemIndex) })); setIndex(Math.max(0, itemIndex - 1)); }}>Delete</button>
                    <button type="button" className="text-[10px] underline" draggable onDragStart={(event) => event.dataTransfer.setData("text/slide", String(itemIndex))}>Move</button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>

          <div
            className="flex min-h-0 items-center justify-center overflow-auto bg-sidebar/30 p-4 lg:p-8"
            onDragOver={(event) => {
              if (Array.from(event.dataTransfer.types).includes("Files")) event.preventDefault();
            }}
            onDrop={(event) => {
              if (!Array.from(event.dataTransfer.types).includes("Files")) return;
              event.preventDefault();
              void addMediaFiles(event.dataTransfer.files);
            }}
          >
            <div className="w-full max-w-[1200px]">
              <SlideRenderer
                slide={slide}
                themeId={deck.theme}
                design={deck.design}
                editable
                selectedTextId={selectedTextId}
                editingTextId={editingTextId}
                onTextSelect={(textId) => { setSelectedTextId(textId); setSelectedMediaId(null); }}
                onEditingTextChange={setEditingTextId}
                onTextChange={updateCanvasText}
                onTextStyleChange={updateTextStyle}
                selectedMediaId={selectedMediaId}
                onMediaSelect={(mediaId) => {
                  setSelectedTextId(null);
                  setSelectedMediaId(mediaId);
                  setSidePanelTab("edit");
                }}
                onMediaChange={updateMedia}
              />
              <div className="mt-3 flex items-center justify-between text-xs text-muted">
                <span>Slide {index + 1} of {deck.slides.length} · {slide.layout}</span>
                <span>Double-click text to edit · drag to reposition</span>
              </div>
            </div>
          </div>

          <aside className="col-span-2 min-h-0 overflow-auto border-t border-line p-4 2xl:col-span-1 2xl:border-l 2xl:border-t-0">
            <nav className="grid grid-cols-2 gap-2" aria-label="Presentation side panel">
              <Button size="sm" variant={sidePanelTab === "assistant" ? "default" : "secondary"} aria-pressed={sidePanelTab === "assistant"} onClick={() => setSidePanelTab("assistant")}>
                <Sparkles className="mr-1.5 h-4 w-4" aria-hidden /> AI improve
              </Button>
              <Button size="sm" variant={sidePanelTab === "edit" ? "default" : "secondary"} aria-pressed={sidePanelTab === "edit"} onClick={() => setSidePanelTab("edit")}>Edit slide</Button>
            </nav>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm"
              multiple
              className="sr-only"
              aria-label="Choose photos or videos"
              onChange={(event) => { void addMediaFiles(event.currentTarget.files ?? []); }}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={uploadingMedia}
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 w-full"
            >
              {uploadingMedia ? <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="mr-1.5 h-4 w-4" aria-hidden />}
              {uploadingMedia ? "Adding media…" : "Add photo or video"}
            </Button>
            <p className="mt-1 text-center text-xs text-muted">Choose from your device or drop files onto the slide · up to 100 MB each</p>
            {mediaError ? <p className="mt-2 text-xs text-danger" role="alert">{mediaError}</p> : null}
            {sidePanelTab === "assistant" ? (
              <div className="mt-4">
                <p className="text-sm font-semibold">Improve this presentation</p>
                <p className="mt-1 text-xs text-muted">Ask for stronger content, a new visual design, or a specific change. The updated deck saves automatically.</p>
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-medium text-muted">Apply chat requests to</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" variant={assistantScope === "slide" ? "default" : "secondary"} aria-pressed={assistantScope === "slide"} onClick={() => setAssistantScope("slide")}>Slide {index + 1}</Button>
                    <Button size="sm" variant={assistantScope === "deck" ? "default" : "secondary"} aria-pressed={assistantScope === "deck"} onClick={() => setAssistantScope("deck")}>Whole deck</Button>
                  </div>
                </div>
                <div className="mt-3 grid gap-2">
                  <Button size="sm" variant="secondary" disabled={assistantBusy} onClick={() => void askAssistant("Improve the selected slide: make its message clearer, more specific, and more useful for the intended audience. Strengthen its content and visual choice while preserving supported facts.", index)}>
                    Improve slide content
                  </Button>
                  <Button size="sm" variant="secondary" disabled={assistantBusy} onClick={() => void askAssistant("Redesign only this slide's visual design. Change its layout, theme, icons, and placement or size of existing uploaded media to make it polished and distinctive. Keep the message and supported facts, and preserve each uploaded media item's id, kind, and filename.", index)}>
                    Redesign slide visuals
                  </Button>
                  <Button size="sm" variant="secondary" disabled={assistantBusy} onClick={() => void askAssistant("Improve the entire presentation. Make the narrative more coherent, strengthen each slide's content, remove repetitive or generic wording, and improve the visual choice for each slide. Preserve factual accuracy and the existing slide count.")}>
                    Improve whole deck
                  </Button>
                </div>
                <ol className="mt-4 max-h-64 space-y-3 overflow-y-auto" aria-live="polite">
                  {assistantMessages.map((message, messageIndex) => (
                    <li key={`${messageIndex}-${message.role}`} className={`rounded-xl p-3 text-sm ${message.role === "user" ? "bg-sidebar" : "border border-line bg-surface"}`}>
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{message.role === "user" ? "You" : "Presentation AI"}</p>
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    </li>
                  ))}
                  {assistantBusy ? <li className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> Updating your presentation…</li> : null}
                </ol>
                {assistantError ? <p className="mt-3 text-xs text-danger" role="alert">{assistantError}</p> : null}
                <form className="mt-4" onSubmit={(event) => { event.preventDefault(); void askAssistant(assistantInput, assistantScope === "slide" ? index : undefined); }}>
                  <label htmlFor="presentation-assistant-prompt" className="sr-only">Ask AI to improve the presentation</label>
                  <textarea
                    id="presentation-assistant-prompt"
                    value={assistantInput}
                    onChange={(event) => setAssistantInput(event.target.value)}
                    maxLength={2000}
                    rows={4}
                    placeholder="e.g. make slide 4 more visual, or shorten the whole deck"
                    className="w-full resize-y rounded-xl border border-line bg-surface p-3 text-sm text-ink outline-none focus:border-ink"
                  />
                  <Button type="submit" size="sm" disabled={assistantBusy || !assistantInput.trim()} className="mt-2 w-full">
                    {assistantBusy ? <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <Send className="mr-1.5 h-4 w-4" aria-hidden />}
                    Ask AI to update deck
                  </Button>
                </form>
              </div>
            ) : (
              <>
            <p className="mt-4 text-sm font-semibold">Slide content</p>
            <p className="mt-1 text-xs text-muted">Double-click text on the slide to edit it. Drag selected text to reposition.</p>
            {slide.media?.length ? (
              <fieldset className="mt-3 space-y-2 rounded-xl border border-line p-3">
                <legend className="px-1 text-xs font-medium text-muted">Media on this slide</legend>
                {slide.media.map((media) => (
                  <Button
                    key={media.id}
                    type="button"
                    size="sm"
                    variant={selectedMediaId === media.id ? "default" : "secondary"}
                    className={`w-full justify-start truncate ${selectedMediaId === media.id ? "!bg-primary !text-primary-foreground" : ""}`}
                    onClick={() => { setSelectedMediaId(media.id); setSelectedTextId(null); }}
                  >
                    <span className="min-w-0 truncate">{media.kind === "image" ? "Photo" : "Video"} · {media.name}</span>
                  </Button>
                ))}
              </fieldset>
            ) : null}
            {selectedMedia ? (
              <fieldset className="mt-3 space-y-3 rounded-xl border border-line bg-surface p-3">
                <legend className="px-1 text-xs font-medium text-muted">Selected {selectedMedia.kind}</legend>
                <p className="break-words text-sm font-medium text-ink">{selectedMedia.name}</p>
                <p className="text-xs text-muted">Drag it on the slide to reposition, or use its corner handle to resize.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="w-full text-danger"
                  onClick={() => {
                    updateSlide({ media: slide.media?.filter((item) => item.id !== selectedMedia.id) });
                    setSelectedMediaId(null);
                  }}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" aria-hidden /> Remove from slide
                </Button>
              </fieldset>
            ) : null}
            {selectedTextId ? (
              <fieldset className="mt-3 space-y-3 rounded-xl border border-line bg-surface p-3">
                <legend className="px-1 text-xs font-medium text-muted">Selected text · {selectedTextId}</legend>
                <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                  <label className="text-xs text-muted">Font size
                    <input
                      type="number"
                      min={12}
                      max={180}
                      value={selectedStyle?.fontSize ?? defaultSelectedFontSize}
                      onChange={(event) => updateTextStyle(selectedTextId, { fontSize: Math.max(12, Math.min(180, Number(event.target.value) || 12)) })}
                      className="mt-1 h-9 w-full rounded-lg border border-line bg-background px-2 text-sm text-ink"
                    />
                  </label>
                  <label className="text-xs text-muted">Color
                    <input
                      aria-label="Selected text color"
                      type="color"
                      value={selectedStyle?.color ?? selectedDefaultColor}
                      onChange={(event) => updateTextStyle(selectedTextId, { color: event.target.value })}
                      className="mt-1 block h-9 w-12 cursor-pointer rounded-lg border border-line bg-background p-1"
                    />
                  </label>
                </div>
                <label className="block text-xs text-muted">Font
                  <select
                    value={selectedStyle?.fontFamily ?? "theme"}
                    onChange={(event) => updateTextStyle(selectedTextId, { fontFamily: event.target.value as SlideTextStyle["fontFamily"] })}
                    className="mt-1 h-9 w-full rounded-lg border border-line bg-background px-2 text-sm text-ink"
                  >
                    <option value="theme">Theme font</option>
                    <option value="serif">Serif</option>
                    <option value="sans">Sans serif</option>
                    <option value="mono">Monospace</option>
                  </select>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <Button size="sm" variant={selectedStyle?.bold ?? selectedTextId === "title" ? "default" : "secondary"} aria-pressed={selectedStyle?.bold ?? selectedTextId === "title"} onClick={() => updateTextStyle(selectedTextId, { bold: !(selectedStyle?.bold ?? selectedTextId === "title") })}>Bold</Button>
                  <Button size="sm" variant={selectedStyle?.italic ? "default" : "secondary"} aria-pressed={selectedStyle?.italic ?? false} onClick={() => updateTextStyle(selectedTextId, { italic: !selectedStyle?.italic })}>Italic</Button>
                  <Button size="sm" variant="secondary" onClick={() => {
                    const styles = { ...slide.textStyles };
                    delete styles[selectedTextId];
                    updateSlide({ textStyles: styles });
                  }}>Reset</Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(["left", "center", "right"] as const).map((align) => (
                    <Button key={align} size="sm" variant={selectedStyle?.align === align ? "default" : "secondary"} aria-pressed={selectedStyle?.align === align} onClick={() => updateTextStyle(selectedTextId, { align })}>{align}</Button>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <label className="mt-4 block text-xs font-medium text-muted">
              Title
              <input
                value={slide.title}
                maxLength={75}
                onChange={(event) => updateSlide({ title: event.target.value }, `slide-title:${index}`)}
                className="mt-1 h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-ink"
              />
            </label>
            <fieldset className="mt-4 space-y-3">
              <legend className="text-xs font-medium text-muted">Bullets · up to 5</legend>
              {slide.bullets.slice(0, 5).map((bullet, bulletIndex) => (
                <div key={bulletIndex} className="flex items-start gap-2">
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">Bullet {bulletIndex + 1}</span>
                    <textarea
                      value={bullet}
                      maxLength={120}
                      rows={2}
                      onChange={(event) => updateSlide(
                        { bullets: slide.bullets.map((item, itemIndex) => itemIndex === bulletIndex ? event.target.value : item) },
                        `slide-bullet:${index}:${bulletIndex}`,
                      )}
                      className="w-full resize-y rounded-xl border border-line bg-surface p-2 text-sm text-ink outline-none focus:border-ink"
                    />
                  </label>
                  <label className="flex items-center gap-1 pt-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={slide.emphasis?.includes(bulletIndex) ?? false}
                      onChange={(event) => {
                        const selected = new Set(slide.emphasis ?? []);
                        if (event.target.checked) selected.add(bulletIndex);
                        else selected.delete(bulletIndex);
                        updateSlide({ emphasis: [...selected] });
                      }}
                    />
                    Emphasis
                  </label>
                </div>
              ))}
            </fieldset>
            <label className="mt-4 block text-xs font-medium text-muted">
              Speaker notes
              <textarea
                value={slide.notes}
                rows={5}
                maxLength={2000}
                onChange={(event) => updateSlide({ notes: event.target.value }, `slide-notes:${index}`)}
                className="mt-1 w-full resize-y rounded-xl border border-line bg-surface p-2 text-sm text-ink outline-none focus:border-ink"
              />
            </label>
            <p className="mt-4 text-xs text-muted">Layout is locked to preserve the visual design. Theme changes re-render the same content and do not call a model.</p>
              </>
            )}
          </aside>
        </div>
      </section>
    </main>
  );
}
