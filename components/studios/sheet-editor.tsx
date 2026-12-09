"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { a1, colName, displayValue, isError, shiftFormula } from "@/lib/sheets/formula";
import { applySheetEdit } from "@/lib/sheets/generate";
import { applySort, cellInput, chartSeries, computed as computeBook, deleteCol, deleteRow, emptySheet, insertCol, insertRow, mergeSelection, optionsFor, setCell, type ChartSpec, type Workbook } from "@/lib/sheets/workbook";
import { Button } from "@/components/ui/button";
import { Composer, ComposerField } from "@/components/ui/bits";

export function SheetHome() {
  const [prompt, setPrompt] = useState("");
  const [items, setItems] = useState<{ id: string; title: string; href: string }[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    void fetch("/api/sheets").then((response) => response.json()).then((body) => setItems(body.items || []));
  }, []);
  async function create() {
    setPending(true);
    setError("");
    const response = await fetch("/api/sheets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: prompt || "Ask for a linen price list" }) });
    const body = await response.json();
    setPending(false);
    if (!response.ok) {
      setError(body.error || "Could not build the workbook.");
      return;
    }
    window.location.href = body.href;
  }
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-3xl font-medium">Sheets</h1>
      <p className="mt-1 text-muted">A real workbook: formulas evaluate in the grid, then export as xlsx, csv, or PDF.</p>
      <form className="mt-4" onSubmit={(event) => { event.preventDefault(); void create(); }}>
        <Composer className="p-3">
          <ComposerField value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Ask for a linen price list" aria-label="Sheet brief" />
          <div className="flex justify-end px-2 pb-1"><Button type="submit" disabled={pending}>{pending ? "Building…" : "Build workbook"}</Button></div>
        </Composer>
      </form>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      <ul className="mt-6 space-y-2">
        {items.map((item) => (
          <li key={item.id}><a className="block rounded-2xl border border-line bg-surface px-4 py-3" href={item.href}>{item.title}</a></li>
        ))}
      </ul>
    </div>
  );
}

export function SheetEditor({ id, initial }: { id: string; initial: Workbook }) {
  const [book, setBook] = useState(initial);
  const [formula, setFormula] = useState("");
  const [sel, setSel] = useState({ r: 0, c: 0, r2: 0, c2: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const history = useRef<Workbook[]>([initial]);
  const future = useRef<Workbook[]>([]);
  const sheet = book.sheets[book.active] ?? book.sheets[0];
  const values = useMemo(() => computeBook(book), [book]);
  const active = a1(sel.c, sel.r);
  const cell = sheet.cells[active];

  useEffect(() => {
    setFormula(cellInput(cell));
  }, [active, cell]);

  function commit(next: Workbook) {
    history.current.push(book);
    if (history.current.length > 40) history.current.shift();
    future.current = [];
    setBook(next);
  }

  function applyRaw(raw: string) {
    const next = structuredClone(book) as Workbook;
    next.sheets[next.active] = setCell(next.sheets[next.active], sel.r, sel.c, raw);
    commit(next);
  }

  function undo() {
    const prev = history.current.pop();
    if (!prev) return;
    future.current.push(book);
    setBook(prev);
  }
  function redo() {
    const next = future.current.pop();
    if (!next) return;
    history.current.push(book);
    setBook(next);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "c") {
        void navigator.clipboard.writeText(cellInput(sheet.cells[active]));
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "v") {
        event.preventDefault();
        void navigator.clipboard.readText().then((text) => applyRaw(text));
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function save() {
    const response = await fetch(`/api/sheets/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workbook: book }) });
    setStatus(response.ok ? "Saved." : "Could not save.");
  }
  async function chat() {
    const next = applySheetEdit(book, note);
    commit(next);
    await fetch(`/api/sheets/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workbook: next, note }) });
    setNote("");
    setStatus("Edit applied.");
  }
  async function exportFile(format: string) {
    await save();
    const response = await fetch(`/api/sheets/${id}?format=${format}`, { method: "POST" });
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${book.title}.${format}`;
    link.click();
  }
  async function importFile(file: File) {
    const form = new FormData();
    form.set("file", file);
    const response = await fetch(`/api/sheets/${id}`, { method: "PUT", body: form });
    const body = await response.json();
    if (body.workbook) setBook(body.workbook);
  }

  function fill(toR: number, toC: number) {
    const next = structuredClone(book) as Workbook;
    const src = next.sheets[next.active].cells[active];
    if (!src) return;
    const r0 = Math.min(sel.r, toR);
    const r1 = Math.max(sel.r, toR);
    const c0 = Math.min(sel.c, toC);
    const c1 = Math.max(sel.c, toC);
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        if (r === sel.r && c === sel.c) continue;
        const dest = a1(c, r);
        if (src.f) next.sheets[next.active].cells[dest] = { ...src, f: shiftFormula(src.f, c - sel.c, r - sel.r) };
        else next.sheets[next.active].cells[dest] = { ...src };
      }
    }
    commit(next);
  }

  function style(partial: NonNullable<typeof cell>["style"]) {
    const next = structuredClone(book) as Workbook;
    const current = next.sheets[next.active].cells[active] || { v: "" };
    current.style = { ...current.style, ...partial };
    next.sheets[next.active].cells[active] = current;
    commit(next);
  }

  const shown = values[sheet.name] || {};
  const charts = book.charts.filter((chart) => chart.sheet === sheet.name);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <Link href="/sheets" className="text-sm">Sheets</Link>
        <strong className="text-sm">{book.title}</strong>
        <input aria-label="Formula bar" className="h-9 min-w-[240px] flex-1 rounded-lg border border-line px-2 text-sm" value={formula} onChange={(event) => setFormula(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") applyRaw(formula); }} />
        <Button size="sm" variant="secondary" onClick={() => style({ bold: !cell?.style?.bold })}>Bold</Button>
        <Button size="sm" variant="secondary" onClick={() => style({ align: "center" })}>Center</Button>
        <Button size="sm" variant="secondary" onClick={() => style({ format: "currency" })}>Currency</Button>
        <Button size="sm" variant="secondary" onClick={() => style({ format: "percent" })}>%</Button>
        <Button size="sm" variant="secondary" onClick={() => style({ format: "date" })}>Date</Button>
        <Button size="sm" variant="secondary" onClick={() => style({ color: "#b45309" })}>Colour</Button>
        <Button size="sm" variant="secondary" onClick={() => style({ border: true })}>Border</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active] = insertRow(next.sheets[next.active], sel.r); commit(next); }}>Insert row</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active] = deleteRow(next.sheets[next.active], sel.r); commit(next); }}>Delete row</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active] = insertCol(next.sheets[next.active], sel.c); commit(next); }}>Insert col</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active] = deleteCol(next.sheets[next.active], sel.c); commit(next); }}>Delete col</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active] = mergeSelection(next.sheets[next.active], sel.r, sel.c, sel.r2, sel.c2); commit(next); }}>Merge</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active] = applySort(next.sheets[next.active], sel.c); commit(next); }}>Sort</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active].frozenRows = sel.r + 1; next.sheets[next.active].frozenCols = sel.c; commit(next); }}>Freeze</Button>
        <Button size="sm" variant="secondary" onClick={() => { const next = structuredClone(book) as Workbook; next.sheets[next.active].filterRow = 0; commit(next); }}>Filter</Button>
        <Button size="sm" variant="secondary" onClick={undo}>Undo</Button>
        <Button size="sm" variant="secondary" onClick={redo}>Redo</Button>
        <Button size="sm" variant="secondary" onClick={() => void save()}>Save</Button>
        <Button size="sm" variant="secondary" onClick={() => void exportFile("xlsx")}>xlsx</Button>
        <Button size="sm" variant="secondary" onClick={() => void exportFile("csv")}>csv</Button>
        <Button size="sm" variant="secondary" onClick={() => void exportFile("pdf")}>PDF</Button>
        <label className="text-xs">
          Import
          <input aria-label="Import workbook" type="file" accept=".xlsx,.csv" className="ml-2 text-xs" onChange={(event) => event.target.files?.[0] && void importFile(event.target.files[0])} />
        </label>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-10 bg-sidebar" />
              {Array.from({ length: sheet.cols }, (_, c) => (
                <th key={c} className="min-w-[96px] border border-line bg-sidebar px-2 py-1 text-xs font-medium">{colName(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: sheet.rows }, (_, r) => (
              <tr key={r}>
                <th className="sticky left-0 z-10 border border-line bg-sidebar px-1 text-xs">{r + 1}</th>
                {Array.from({ length: sheet.cols }, (_, c) => {
                  const ref = a1(c, r);
                  const item = sheet.cells[ref];
                  const value = shown[ref] ?? item?.v ?? "";
                  const selected = r >= Math.min(sel.r, sel.r2) && r <= Math.max(sel.r, sel.r2) && c >= Math.min(sel.c, sel.c2) && c <= Math.max(sel.c, sel.c2);
                  const text = editing === ref ? undefined : displayValue(isError(value as never) ? value as never : value as never, item?.style?.format);
                  return (
                    <td
                      key={c}
                      className={`border px-0 ${selected ? "border-emerald" : "border-line"}`}
                      style={{ background: item?.style?.fill, color: item?.style?.color, fontWeight: item?.style?.bold ? 700 : 400, textAlign: item?.style?.align, minWidth: sheet.colWidths?.[c] }}
                      onMouseDown={() => { setSel({ r, c, r2: r, c2: c }); setEditing(null); }}
                      onDoubleClick={() => setEditing(ref)}
                    >
                      {editing === ref ? (
                        optionsFor(sheet, ref) ? (
                          <select aria-label={ref} className="h-8 w-full bg-transparent px-1" defaultValue={String(item?.v ?? "")} onChange={(event) => { applyRaw(event.target.value); setEditing(null); }}>
                            {(optionsFor(sheet, ref) || []).map((option) => <option key={option}>{option}</option>)}
                          </select>
                        ) : (
                        <input
                          aria-label={ref}
                          autoFocus
                          className="h-8 w-full bg-transparent px-1 outline-none"
                          defaultValue={cellInput(item)}
                          onBlur={(event) => { applyRaw(event.target.value); setEditing(null); }}
                          onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
                        />
                        )
                      ) : (
                        <button type="button" className="relative flex h-8 w-full items-center px-1 text-left" onDoubleClick={() => setEditing(ref)}>
                          {String(text ?? "")}
                          {selected && r === sel.r && c === sel.c ? <span className="absolute bottom-0 right-0 h-2 w-2 cursor-crosshair bg-emerald" onMouseDown={(event) => { event.stopPropagation(); fill(sel.r + 3, sel.c); }} /> : null}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-3 py-2">
        {book.sheets.map((item, index) => (
          <button type="button" key={item.name} className={`h-8 rounded-full px-3 text-sm ${index === book.active ? "bg-ink text-white" : "bg-sidebar"}`} onClick={() => setBook({ ...book, active: index })}>{item.name}</button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => commit({ ...book, sheets: [...book.sheets, emptySheet(`Sheet${book.sheets.length + 1}`)] })}>+ Sheet</Button>
        <Button size="sm" variant="ghost" onClick={() => fill(sel.r + 3, sel.c)}>Fill down</Button>
        <form className="ml-auto flex gap-2" onSubmit={(event) => { event.preventDefault(); void chat(); }}>
          <input aria-label="Ask the sheet" value={note} onChange={(event) => setNote(event.target.value)} placeholder="add a tax column at 18%" className="h-9 w-64 rounded-full border border-line px-3 text-sm" />
          <Button size="sm" type="submit">Edit</Button>
        </form>
        {status ? <span className="text-xs text-muted">{status}</span> : null}
      </div>
      {charts.length ? (
        <div className="grid gap-3 border-t border-line p-3 md:grid-cols-2">
          {charts.map((chart) => <ChartView key={chart.title} book={book} chart={chart} />)}
        </div>
      ) : null}
    </div>
  );
}

function ChartView({ book, chart }: { book: Workbook; chart: ChartSpec }) {
  const series = chartSeries(book, chart);
  const max = Math.max(1, ...series.values);
  return (
    <figure className="rounded-2xl border border-line p-3">
      <figcaption className="text-sm font-medium">{chart.title}</figcaption>
      {chart.type === "pie" ? (
        <p className="mt-2 text-sm">{series.labels.map((label, i) => `${label}: ${series.values[i]}`).join(" · ")}</p>
      ) : chart.type === "line" || chart.type === "area" ? (
        <svg viewBox="0 0 200 80" className="mt-3 h-32 w-full" aria-hidden>
          <polyline fill={chart.type === "area" ? "rgba(16,185,129,.2)" : "none"} stroke="#10b981" strokeWidth="2" points={series.values.map((value, i) => `${(i / Math.max(1, series.values.length - 1)) * 200},${80 - (value / max) * 70}`).join(" ")} />
        </svg>
      ) : (
        <div className="mt-3 flex h-32 items-end gap-2">
          {series.values.map((value, i) => (
            <div key={series.labels[i]} className="flex flex-1 flex-col items-center justify-end">
              <div className="w-full rounded-t bg-emerald" style={{ height: `${(value / max) * 100}%` }} />
              <span className="mt-1 text-[10px]">{series.labels[i]}</span>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
