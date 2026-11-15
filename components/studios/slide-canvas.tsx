"use client";

import { useState } from "react";
import type { CanvasElement, SlideOutline } from "@/lib/slides/outline";
import { elementsFromOutline, normalizeElement } from "@/lib/slides/outline";

export function SlideCanvas({ slides, onChange }: { slides: SlideOutline[]; onChange: (slides: SlideOutline[]) => void }) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const slide = slides[index];
  const elements = slide ? elementsFromOutline(slide) : [];
  const current = elements.find((element) => element.id === selected) ?? null;

  function update(id: string, patch: Partial<CanvasElement>) {
    const next = slides.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const list = elementsFromOutline(item).map((element) => (element.id === id ? { ...element, ...patch } : element));
      return { ...item, elements: list, title: list.find((element) => element.kind === "text")?.text || item.title };
    });
    onChange(next);
  }

  function add(kind: CanvasElement["kind"]) {
    if (!slide) return;
    const element = normalizeElement({
      id: crypto.randomUUID(),
      kind,
      x: 12,
      y: 20,
      w: kind === "text" ? 40 : 28,
      h: kind === "text" ? 12 : 22,
      text: kind === "text" ? "New text" : "",
      fontSize: 20,
      fill: kind === "shape" ? "F59E0B" : "transparent",
      values: [3, 5, 2, 6],
      rows: [["Name", "Value"], ["Linen", "48"]],
    });
    onChange(slides.map((item, itemIndex) => itemIndex === index ? { ...item, elements: [...elementsFromOutline(item), element] } : item));
    setSelected(element.id);
  }

  function drag(id: string, event: React.PointerEvent<HTMLButtonElement>) {
    const board = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!board) return;
    const move = (pointer: PointerEvent) => {
      const x = Math.max(0, Math.min(90, ((pointer.clientX - board.left) / board.width) * 100));
      const y = Math.max(0, Math.min(80, ((pointer.clientY - board.top) / board.height) * 100));
      update(id, { x, y });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  if (!slide) return null;
  return (
    <div className="grid gap-3 lg:grid-cols-[140px_1fr]">
      <ol className="space-y-2">
        {slides.map((item, itemIndex) => (
          <li key={item.id}>
            <button type="button" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", String(itemIndex))} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
              const from = Number(event.dataTransfer.getData("text/plain"));
              if (Number.isNaN(from) || from === itemIndex) return;
              const next = [...slides];
              const [moved] = next.splice(from, 1);
              next.splice(itemIndex, 0, moved);
              onChange(next);
              setIndex(itemIndex);
            }} className={`w-full rounded-xl border p-2 text-left text-xs ${itemIndex === index ? "border-ink" : "border-line"}`} onClick={() => setIndex(itemIndex)}>
              <span className="block aspect-video rounded bg-sidebar p-1">{item.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div>
        {current ? (
          <div className="mb-2 flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 text-xs shadow-sm">
            <label>Size <input aria-label="Font size" type="number" className="h-8 w-14" value={current.fontSize} onChange={(event) => update(current.id, { fontSize: Number(event.target.value) })} /></label>
            <button type="button" aria-pressed={current.bold} className="h-8 w-8 rounded-full" onClick={() => update(current.id, { bold: !current.bold })}>B</button>
            <button type="button" aria-pressed={current.italic} className="h-8 w-8 rounded-full italic" onClick={() => update(current.id, { italic: !current.italic })}>I</button>
            <button type="button" aria-pressed={current.underline} className="h-8 w-8 rounded-full underline" onClick={() => update(current.id, { underline: !current.underline })}>U</button>
            <button type="button" aria-pressed={current.strike} className="h-8 w-8 rounded-full line-through" onClick={() => update(current.id, { strike: !current.strike })}>S</button>
            {(["left", "center", "right"] as const).map((align) => <button type="button" key={align} className="h-8 rounded-full px-2" onClick={() => update(current.id, { align })}>{align}</button>)}
            <input aria-label="Colour" value={current.color} onChange={(event) => update(current.id, { color: event.target.value.replace("#", "") })} className="h-8 w-20 rounded-lg border border-line px-1" />
            <button type="button" className="h-8 rounded-full bg-ink px-2 text-white" onClick={() => update(current.id, { text: current.text.replace(/\s+/g, " ").trim() })}>Rewrite</button>
          </div>
        ) : null}
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-[#F8F5F1]">
          {elements.map((element) => (
            <button
              key={element.id}
              type="button"
              onPointerDown={(event) => { setSelected(element.id); drag(element.id, event); }}
              className={`absolute text-left ${selected === element.id ? "ring-2 ring-ink" : ""}`}
              style={{ left: `${element.x}%`, top: `${element.y}%`, width: `${element.w}%`, height: `${element.h}%`, color: `#${element.color}`, fontSize: element.fontSize, fontWeight: element.bold ? 700 : 400, fontStyle: element.italic ? "italic" : "normal", textDecoration: `${element.underline ? "underline" : ""} ${element.strike ? "line-through" : ""}`, textAlign: element.align, background: element.kind === "shape" ? `#${element.fill}` : element.kind === "chart" ? "#fff" : "transparent", borderRadius: element.shape === "ellipse" ? 999 : 8 }}
            >
              {element.kind === "text" ? element.text : element.kind === "chart" ? element.values.map((value) => "▇".repeat(value)).join(" ") : element.kind === "table" ? element.rows.map((row) => row.join(" · ")).join("\n") : ""}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="h-10 rounded-full bg-sidebar px-3 text-sm" onClick={() => add("text")}>Text</button>
          <button type="button" className="h-10 rounded-full bg-sidebar px-3 text-sm" onClick={() => add("shape")}>Shape</button>
          <button type="button" className="h-10 rounded-full bg-sidebar px-3 text-sm" onClick={() => add("chart")}>Chart</button>
          <button type="button" className="h-10 rounded-full bg-sidebar px-3 text-sm" onClick={() => add("table")}>Table</button>
        </div>
        <label className="mt-3 block text-sm">Speaker notes
          <textarea aria-label="Speaker notes" value={slide.notes} onChange={(event) => onChange(slides.map((item, itemIndex) => itemIndex === index ? { ...item, notes: event.target.value } : item))} className="mt-1 min-h-20 w-full rounded-xl border border-line p-2" />
        </label>
      </div>
    </div>
  );
}
