"use client";

import { useEffect, useMemo, useState } from "react";
import { ProviderMark } from "@/components/models/provider-mark";
import { Badge, Card, EmptyState, ShimmerLine, TextInput } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "chat", label: "Chat" },
  { id: "vision", label: "Vision" },
  { id: "image", label: "Image" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "embeddings", label: "Embedding" },
  { id: "reasoning", label: "Reasoning" },
  { id: "code", label: "Coding" },
] as const;

type Row = { ref: string; name: string; provider: string; context: number | null; capabilities: string[]; needsKey: boolean; source: string };

function matches(row: Row, filter: string) {
  if (filter === "all") return true;
  if (filter === "audio") return row.capabilities.some((item) => item === "tts" || item === "stt");
  if (filter === "vision") return row.capabilities.includes("vision");
  return row.capabilities.includes(filter);
}

export function ModelCatalog() {
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState({ openrouter: 0, huggingface: 0, connected: 0 });
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [useCase, setUseCase] = useState("chat");
  const [modelRef, setModelRef] = useState("auto");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void fetch("/api/catalog")
      .then((response) => response.json())
      .then((body) => {
        setRows(body.models ?? []);
        setCounts(body.counts ?? counts);
        setLoading(false);
      })
      .catch(() => { setFailed(true); setLoading(false); });
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => matches(row, filter) && (!needle || row.name.toLowerCase().includes(needle) || row.provider.toLowerCase().includes(needle))).slice(0, 400);
  }, [rows, filter, query]);
  const assignable = rows.filter((row) => row.source === "connected");

  return (
    <div>
      <h1 className="text-2xl font-medium">Models</h1>
      <p className="mt-1 text-sm text-muted">Northstar routes across every connected model. The public catalog stays browsable before you add a key. {counts.openrouter + counts.huggingface} models from OpenRouter and Hugging Face.</p>
      <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={async (event) => { event.preventDefault(); const response = await fetch("/api/models", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ useCase, modelRef }) }); const body = await response.json(); setNotice(response.ok ? "Assignment saved." : body.error); }}>
        <Select label="Task" value={useCase} onValueChange={setUseCase} options={["chat", "code", "research", "images", "video", "slides", "websites", "documents", "agents"].map((item) => ({ value: item, label: item }))} className="w-40" />
        <Select label="Model" value={modelRef} onValueChange={setModelRef} options={[{ value: "auto", label: "Northstar" }, ...assignable.map((model) => ({ value: model.ref, label: model.name }))]} className="w-64" />
        <Button type="submit">Assign</Button>
      </form>
      {notice ? <p className="mt-2 text-sm" role="status">{notice}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)} className={`rounded-full px-3 py-1.5 text-sm ${filter === item.id ? "bg-ink text-white" : "bg-sidebar text-muted"}`}>{item.label}</button>
        ))}
      </div>
      <TextInput className="mt-3" aria-label="Search models" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search models" />
      {loading ? <Card className="mt-4"><ShimmerLine /></Card> : null}
      {failed ? <p className="mt-4 text-sm text-danger" role="alert">The catalog did not load.</p> : null}
      {!loading && !visible.length ? <div className="mt-4"><EmptyState title="No models in this filter" body="Try another capability, or clear the search." /></div> : null}
      <ul className="mt-4 grid gap-2">
        {visible.map((row) => (
          <li key={row.ref} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2">
            <ProviderMark provider={row.provider} size={22} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{row.name}</p>
              <p className="text-xs text-muted">{row.provider}{row.context ? ` · ${row.context.toLocaleString()} tokens` : ""}</p>
            </div>
            {row.needsKey ? <Badge tone="amber">Needs key</Badge> : <Badge tone="emerald">Connected</Badge>}
          </li>
        ))}
      </ul>
    </div>
  );
}
