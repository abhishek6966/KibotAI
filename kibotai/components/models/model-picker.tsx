"use client";

import { useEffect, useMemo, useState } from "react";
import { Rocket, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef } from "react";
import { brand } from "@/lib/brand";
import type { ModelCardData } from "@/lib/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/bits";
import { Pop, PopContent, PopTrigger } from "@/components/ui/menu";
import { ProviderMark, SpeedBadges } from "@/components/models/provider-mark";
import { cn } from "@/lib/utils";

export type Selection = { mode: "auto" | "manual"; refs: string[] };

const TABS = ["Popular", "Intelligent", "Latest"] as const;

export function ModelPicker({
  open,
  onOpenChange,
  selection,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selection: Selection;
  onApply: (selection: Selection) => void;
}) {
  const [models, setModels] = useState<ModelCardData[]>([]);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Popular");
  const [query, setQuery] = useState("");
  const [caps, setCaps] = useState<string[]>([]);
  const [draft, setDraft] = useState<Selection>(selection);
  const [error, setError] = useState("");
  const parentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(selection);
    void fetch("/api/models")
      .then((response) => response.json())
      .then((body: { models?: ModelCardData[] }) => setModels(body.models ?? []))
      .catch(() => setError("Could not load models."));
  }, [open, selection]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = models.filter((model) => !model.capabilities.every((cap) => cap === "embeddings" || cap === "tts" || cap === "stt"));
    if (q) list = list.filter((model) => `${model.name} ${model.modelId} ${model.provider}`.toLowerCase().includes(q));
    if (caps.length) list = list.filter((model) => caps.every((cap) => model.capabilities.includes(cap)));
    if (tab === "Intelligent") list = list.filter((model) => model.capabilities.includes("reasoning") || model.cost === "high");
    if (tab === "Latest") list = [...list].sort((a, b) => versionOf(b.modelId) - versionOf(a.modelId));
    if (tab === "Popular") list = list.filter((model) => model.capabilities.includes("chat") || model.capabilities.includes("image") || model.capabilities.includes("video"));
    return list;
  }, [models, query, tab, caps]);

  const rows = Math.ceil(filtered.length / 2);
  const virtualizer = useVirtualizer({ count: rows, getScrollElement: () => parentRef.current, estimateSize: () => 92, overscan: 6 });

  function toggle(ref: string) {
    setDraft((current) => {
      if (current.mode === "auto") return { mode: "manual", refs: [ref] };
      const has = current.refs.includes(ref);
      const refs = has ? current.refs.filter((item) => item !== ref) : [...current.refs, ref];
      if (refs.length > 5) return current;
      return { mode: refs.length ? "manual" : "auto", refs };
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(780px,calc(100dvh-24px))] flex-col p-0" aria-describedby="model-picker-sub">
        <div className="border-b border-line px-6 pb-4 pt-6">
          <DialogTitle className="text-2xl font-medium tracking-tight">Choose a model</DialogTitle>
          <DialogDescription id="model-picker-sub" className="mt-1 text-sm text-muted">
            {brand.routerName} {brand.routerTagline}
          </DialogDescription>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-sidebar p-1">
              {TABS.map((item) => (
                <button key={item} type="button" onClick={() => setTab(item)} className={cn("rounded-full px-3 py-1.5 text-sm", tab === item ? "bg-surface shadow-sm" : "text-muted")} aria-pressed={tab === item}>
                  {item}
                </button>
              ))}
            </div>
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search models" className="pl-9" aria-label="Search models" autoFocus />
            </div>
            <Pop>
              <PopTrigger className="inline-flex h-11 items-center gap-2 rounded-[14px] border border-line px-3 text-sm">
                <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filter
              </PopTrigger>
              <PopContent>
                {["chat", "reasoning", "code", "vision", "image", "video"].map((cap) => (
                  <label key={cap} className="flex items-center gap-2 py-1 capitalize">
                    <input type="checkbox" checked={caps.includes(cap)} onChange={() => setCaps((current) => (current.includes(cap) ? current.filter((item) => item !== cap) : [...current, cap]))} />
                    {cap}
                  </label>
                ))}
              </PopContent>
            </Pop>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-6 py-3">
          <button type="button" onClick={() => setDraft({ mode: "auto", refs: [] })} className={cn("mb-3 flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left", draft.mode === "auto" ? "border-ink" : "border-line")}>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-sidebar"><Rocket className="h-4 w-4" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{brand.routerName}</span>
              <span className="block text-sm text-muted">Routes each message to the strongest model you have for it.</span>
            </span>
            <RoundCheck checked={draft.mode === "auto"} />
          </button>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {!models.length ? (
            <p className="rounded-2xl bg-sidebar px-4 py-6 text-sm text-muted">No models yet. Paste a provider key and {brand.name} will list the models that key can call.</p>
          ) : (
            <div ref={parentRef} className="h-[360px] overflow-auto pr-1">
              <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
                {virtualizer.getVirtualItems().map((virtual) => {
                  const left = filtered[virtual.index * 2];
                  const right = filtered[virtual.index * 2 + 1];
                  return (
                    <div key={virtual.key} className="absolute left-0 grid w-full grid-cols-1 gap-2 sm:grid-cols-2" style={{ transform: `translateY(${virtual.start}px)` }}>
                      {left ? <ModelRow model={left} checked={draft.refs.includes(left.ref)} onToggle={() => toggle(left.ref)} /> : null}
                      {right ? <ModelRow model={right} checked={draft.refs.includes(right.ref)} onToggle={() => toggle(right.ref)} /> : <span />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-4">
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-sidebar" aria-label="Reset selection" onClick={() => setDraft({ mode: "auto", refs: [] })}>
            <RotateCcw className="h-4 w-4" />
          </button>
          <span className="text-sm text-muted">{draft.mode === "auto" ? "Auto" : `${draft.refs.length}/5 models selected`}</span>
          <Button type="button" onClick={() => { onApply(draft.refs.length > 5 ? { ...draft, refs: draft.refs.slice(0, 5) } : draft); onOpenChange(false); }}>
            Apply for this chat
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModelRow({ model, checked, onToggle }: { model: ModelCardData; checked: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className={cn("flex items-center gap-3 rounded-2xl border px-3 py-3 text-left", checked ? "border-ink" : "border-line")} aria-pressed={checked}>
      <ProviderMark provider={model.provider} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{model.name}</span>
        <span className="mt-1 flex"><SpeedBadges speed={model.speed} cost={model.cost} /></span>
      </span>
      <RoundCheck checked={checked} />
    </button>
  );
}

function RoundCheck({ checked }: { checked: boolean }) {
  return <span className={cn("h-5 w-5 rounded-full border", checked ? "border-ink bg-ink" : "border-line")} aria-hidden />;
}

function versionOf(id: string) {
  const matches = [...id.matchAll(/(\d+(?:\.\d+)?)/g)].map((item) => Number(item[1]));
  return matches.length ? Math.max(...matches.filter((n) => n < 100)) : 0;
}

export function useSelection() {
  const [selection, setSelection] = useState<Selection>({ mode: "auto", refs: [] });
  useEffect(() => {
    const raw = localStorage.getItem("kibotai-selection");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Selection;
      if (parsed?.mode) setSelection(parsed);
    } catch {
      /* ignore */
    }
  }, []);
  function apply(next: Selection) {
    setSelection(next);
    localStorage.setItem("kibotai-selection", JSON.stringify(next));
  }
  return { selection, apply };
}
