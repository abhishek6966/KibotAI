"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/bits";

export default function SearchPage() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ docId: string; title: string; snippet: string }[]>([]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-medium">Search history</h1>
      <form className="mt-4 flex gap-2" onSubmit={async (event) => { event.preventDefault(); const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`); const body = await response.json(); setHits(body.hits ?? []); }}>
        <label className="sr-only" htmlFor="q">Search</label>
        <TextInput id="q" value={q} onChange={(event) => setQ(event.target.value)} className="h-12 flex-1 rounded-full" />
        <Button type="submit" size="lg">Search</Button>
      </form>
      <ul className="mt-6 space-y-3">{hits.map((hit) => <li key={hit.docId} className="rounded-2xl border border-line p-3"><p className="font-medium">{hit.title}</p><p className="text-sm text-muted">{hit.snippet}</p></li>)}</ul>
    </div>
  );
}
