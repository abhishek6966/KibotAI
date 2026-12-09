"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { ContentPlan, PlanSlide, VisualKind } from "@/lib/slides/content-plan";

const KINDS: VisualKind[] = ["chart", "image", "diagram", "artwork"];

export function ContentPlanEditor({ id, initial }: { id: string; initial: ContentPlan }) {
  const router = useRouter();
  const [plan, setPlan] = useState(initial);
  const [building, setBuilding] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState("");

  function updateSlide(index: number, patch: Partial<PlanSlide>) {
    setPlan((current) => ({
      ...current,
      slides: current.slides.map((slide, item) => item === index ? { ...slide, ...patch } : slide),
    }));
  }

  function move(index: number, dir: -1 | 1) {
    setPlan((current) => {
      const slides = [...current.slides];
      const target = index + dir;
      if (target < 0 || target >= slides.length) return current;
      [slides[index], slides[target]] = [slides[target], slides[index]];
      return { ...current, slides };
    });
  }

  async function build() {
    setBuilding(true);
    setError("");
    setLog(["Saving the plan"]);
    try {
      const saved = await fetch(`/api/decks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, title: plan.title }),
      });
      if (!saved.ok) {
        setError("The plan could not be saved.");
        setBuilding(false);
        return;
      }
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
          const event = JSON.parse(line.slice(5)) as { type?: string; message?: string; title?: string };
          if (event.message) setLog((current) => [...current, event.message as string]);
          else if (event.title) setLog((current) => [...current, event.title as string]);
        }
      }
      router.refresh();
    } catch {
      setError("The build did not finish. The plan is still here.");
    } finally {
      setBuilding(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-sm text-muted">Content plan</p>
      <label className="mt-2 block text-sm" htmlFor="plan-title">Deck title</label>
      <input id="plan-title" value={plan.title} onChange={(event) => setPlan({ ...plan, title: event.target.value })} className="mt-1 h-11 w-full rounded-2xl border border-line px-3" />
      <p className="mt-3 text-sm text-muted">{plan.audience}. {plan.goal}</p>
      <ol className="mt-6 space-y-4">
        {plan.slides.map((slide, index) => (
          <li key={slide.id} className="rounded-[24px] border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs uppercase tracking-wide text-muted">{index + 1}. {slide.purpose}</p>
              <div className="flex gap-1">
                <button type="button" className="h-8 rounded-full bg-sidebar px-2 text-xs" onClick={() => move(index, -1)}>Up</button>
                <button type="button" className="h-8 rounded-full bg-sidebar px-2 text-xs" onClick={() => move(index, 1)}>Down</button>
                <button type="button" className="h-8 rounded-full bg-sidebar px-2 text-xs" disabled={plan.slides.length <= 3} onClick={() => setPlan({ ...plan, slides: plan.slides.filter((item) => item.id !== slide.id) })}>Remove</button>
              </div>
            </div>
            <label className="mt-3 block text-sm" htmlFor={`title-${slide.id}`}>Title</label>
            <input id={`title-${slide.id}`} value={slide.title} onChange={(event) => updateSlide(index, { title: event.target.value })} className="mt-1 h-11 w-full rounded-2xl border border-line px-3" />
            <label className="mt-3 block text-sm" htmlFor={`bullets-${slide.id}`}>Bullets</label>
            <textarea id={`bullets-${slide.id}`} value={slide.bullets.join("\n")} onChange={(event) => updateSlide(index, { bullets: event.target.value.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 6) })} className="mt-1 min-h-28 w-full rounded-2xl border border-line p-3" />
            <label className="mt-3 block text-sm" htmlFor={`notes-${slide.id}`}>Speaker notes</label>
            <textarea id={`notes-${slide.id}`} value={slide.notes} onChange={(event) => updateSlide(index, { notes: event.target.value })} className="mt-1 min-h-16 w-full rounded-2xl border border-line p-3" />
            <label className="mt-3 block text-sm" htmlFor={`visual-${slide.id}`}>Suggested visual</label>
            <select id={`visual-${slide.id}`} value={slide.visual.kind} onChange={(event) => updateSlide(index, { visual: { ...slide.visual, kind: event.target.value as VisualKind } })} className="mt-1 h-11 rounded-2xl border border-line px-3">
              {KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
            </select>
            <p className="mt-2 text-sm text-muted">{slide.visual.caption}{slide.visual.imagePrompt ? ` · ${slide.visual.imagePrompt}` : ""}{slide.visual.diagram ? ` · ${slide.visual.diagram}` : ""}{slide.visual.chart ? ` · ${slide.visual.chart.series}` : ""}</p>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex gap-2">
        <Button type="button" variant="secondary" onClick={() => setPlan({ ...plan, slides: [...plan.slides, { id: `plan-extra-${plan.slides.length + 1}`, purpose: "Added", title: "New point", bullets: ["State the point.", "Say who it is for.", "Leave numbers as [placeholder]."], notes: "Say why this slide exists.", visual: { kind: "artwork", caption: "Simple mark" } }] })}>Add slide</Button>
        <Button type="button" disabled={building} onClick={() => void build()}>{building ? "Building…" : "Build the deck"}</Button>
      </div>
      {error ? <p className="mt-3 text-sm text-danger" role="alert">{error}</p> : null}
      {log.length ? <ol className="mt-4 space-y-1 text-sm text-muted">{log.map((line, index) => <li key={`${line}-${index}`}>{line}</li>)}</ol> : null}
    </div>
  );
}
