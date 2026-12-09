"use client";

import { useEffect, useState } from "react";
import { parseVersion, searchImages, versionChain, type ImageVersion } from "@/lib/images/library-index";

type Row = { id: string; title: string; preview: string | null; meta?: Record<string, unknown>; createdAt?: string };

export default function ImageLibraryPage() {
  const [items, setItems] = useState<ImageVersion[]>([]);
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState("All");
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");

  useEffect(() => {
    void fetch("/api/library").then((response) => response.json()).then((body: { items?: Row[] }) => {
      const images = (body.items ?? []).filter((item) => (item as { kind?: string }).kind === "image" || item.preview);
      setItems(images.map((item) => parseVersion(item.meta ?? {}, { id: item.id, title: item.title, preview: item.preview, createdAt: item.createdAt || "" })));
    });
  }, []);

  const collections = ["All", ...new Set(items.map((item) => item.collection).filter(Boolean))];
  const shown = searchImages(items, query).filter((item) => collection === "All" || item.collection === collection);
  const history = left ? versionChain(items, left) : [];
  const a = items.find((item) => item.id === left);
  const b = items.find((item) => item.id === right);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-medium">Image library</h1>
      <p className="mt-1 text-sm text-muted">Compare two versions, or follow a version history.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <input aria-label="Search images" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="h-10 rounded-full border border-line px-3" />
        <label className="text-sm">Collection
          <select aria-label="Collection" className="ml-2 h-10 rounded-full border border-line px-3" value={collection} onChange={(event) => setCollection(event.target.value)}>
            {collections.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>
      {history.length > 1 ? <p className="mt-4 text-sm">History: {history.map((item) => item.title).join(" → ")}</p> : null}
      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {shown.map((item) => (
          <li key={item.id}>
            <button type="button" className="w-full rounded-2xl border border-line p-2 text-left" onClick={() => setLeft(item.id)}>
              {item.preview ? <img src={item.preview} alt={item.title} className="aspect-square w-full object-cover" /> : <span className="block aspect-square bg-sidebar" />}
              <span className="mt-2 block text-sm">{item.title}</span>
            </button>
            <button type="button" className="mt-1 text-xs underline" onClick={() => setRight(item.id)}>Compare</button>
          </li>
        ))}
      </ul>
      <section className="mt-8 grid gap-4 md:grid-cols-2" aria-label="Compare">
        {[a, b].map((item, index) => (
          <article key={index} className="rounded-2xl border border-line p-3">
            <p className="text-sm font-medium">{item?.title || (index === 0 ? "Pick a version" : "Pick a comparison")}</p>
            {item?.preview ? <img src={item.preview} alt={item.title} className="mt-2 w-full" /> : null}
          </article>
        ))}
      </section>
    </div>
  );
}
