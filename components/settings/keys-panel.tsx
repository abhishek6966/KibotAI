"use client";

import { useEffect, useMemo, useState } from "react";
import { ambiguousChoices, detectionLabel, detectPrefix, providerChoices } from "@/lib/providers/detect";
import { PROVIDERS } from "@/lib/providers/catalog";
import type { ProviderId } from "@/lib/providers/types";
import { ProviderMark } from "@/components/models/provider-mark";
import { Button } from "@/components/ui/button";
import { Card, Field, TextArea, TextInput } from "@/components/ui/bits";

type SavedKey = { id: string; label: string; hint: string; provider: string };
type CardError = { title: string; detail: string; fix: string; href?: string; provider?: string };
type Choice = { id: string; label: string; keyPage: string };

export function KeysPanel({ onSaved }: { onSaved?: () => void }) {
  const [key, setKey] = useState("");
  const [provider, setProvider] = useState<string>("");
  const [baseUrl, setBaseUrl] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [secret, setSecret] = useState("");
  const [query, setQuery] = useState("");
  const [keys, setKeys] = useState<SavedKey[]>([]);
  const [error, setError] = useState<CardError | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const guess = key.trim() ? detectPrefix(key) : null;
  const form = provider && provider in PROVIDERS ? PROVIDERS[provider as ProviderId].form : guess && guess !== "ambiguous" ? PROVIDERS[guess].form : undefined;
  const choices = useMemo(() => {
    const list = guess === "ambiguous" ? ambiguousChoices(key) : providerChoices();
    const needle = query.trim().toLowerCase();
    return needle ? list.filter((item) => item.label.toLowerCase().includes(needle) || item.id.includes(needle)) : list;
  }, [guess, key, query]);

  useEffect(() => {
    void fetch("/api/keys").then((response) => response.json()).then((body) => setKeys(body.keys ?? [])).catch(() => setKeys([]));
  }, [notice]);

  useEffect(() => {
    if (guess && guess !== "ambiguous") setProvider(guess);
  }, [guess]);

  async function save(probeLikely = false) {
    setPending(true);
    setError(null);
    setNotice("");
    const response = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: key.trim() || "local-endpoint", provider: provider || undefined, baseUrl: baseUrl || undefined, region: region || undefined, secret: secret || undefined, probeLikely }),
    });
    const body = await response.json();
    setPending(false);
    if (response.status === 409 && body.code === "choose_provider") {
      setError({ title: "Choose a provider", detail: "This key matches more than one provider.", fix: "Pick the service that issued it, then save again." });
      return;
    }
    if (!response.ok) {
      setError({ title: body.title || body.error || "That key was not accepted", detail: body.detail || "The provider did not accept the key.", fix: body.fix || "Check the value and try again.", href: body.href, provider: body.provider });
      return;
    }
    setNotice(`Saved ${body.label}. ${body.modelCount} models.`);
    setKey("");
    setSecret("");
    onSaved?.();
  }

  return (
    <div>
      <h1 className="text-2xl font-medium">API keys</h1>
      <p className="mt-1 text-sm text-muted">{detectionLabel(key)} The full key is never shown again.</p>
      <form className="mt-4 grid gap-3" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
        <Field label="Key or service account">
          <TextArea aria-label="API key" value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" rows={4} placeholder="Paste a key, an AQ. Google token, or a Vertex service-account JSON" />
        </Field>
        {guess === "ambiguous" ? (
          <div>
            <Field label="Provider">
              <TextInput aria-label="Search providers" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search providers" />
            </Field>
            <ul className="mt-2 grid max-h-64 gap-1 overflow-auto sm:grid-cols-2">
              {choices.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-pressed={provider === item.id} onClick={() => setProvider(item.id)} className={`flex w-full items-center gap-2 rounded-2xl border px-3 py-2 text-left text-sm ${provider === item.id ? "border-ink bg-sidebar" : "border-line"}`}>
                    <ProviderMark provider={item.id} size={22} />
                    <span>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
            {key.trim().startsWith("sk-") ? <Button type="button" variant="secondary" className="mt-2" disabled={pending} onClick={() => void save(true)}>Try likely matches</Button> : null}
          </div>
        ) : null}
        {form === "azure" || form === "custom" || form === "local" ? (
          <Field label={form === "azure" ? "Azure endpoint" : "Base URL"} hint={form === "local" ? "Ollama and LM Studio do not need a key." : undefined}>
            <TextInput aria-label="Base URL" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder={form === "azure" ? "https://example.openai.azure.com" : "http://127.0.0.1:11434/v1"} />
          </Field>
        ) : null}
        {form === "bedrock" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Secret access key"><TextInput aria-label="Secret access key" value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="off" /></Field>
            <Field label="Region"><TextInput aria-label="Region" value={region} onChange={(event) => setRegion(event.target.value)} /></Field>
          </div>
        ) : null}
        <Button type="submit" disabled={pending}>{pending ? "Checking" : "Save key"}</Button>
      </form>
      {error ? (
        <Card className="mt-4">
          <div className="flex items-start gap-3">
            {error.provider ? <ProviderMark provider={error.provider} size={28} /> : null}
            <div>
              <p className="font-medium">{error.title}</p>
              <p className="mt-1 text-sm text-muted">{error.detail}</p>
              <p className="mt-1 text-sm">{error.fix}</p>
              {error.href ? <a className="mt-2 inline-block text-sm underline" href={error.href} target="_blank" rel="noreferrer">Open the key page</a> : null}
            </div>
          </div>
        </Card>
      ) : null}
      {notice ? <p className="mt-3 text-sm" role="status">{notice}</p> : null}
      <ul className="mt-4 space-y-2">
        {keys.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2"><ProviderMark provider={item.provider} size={22} /><span className="truncate">{item.label} ····{item.hint}</span></span>
            <Button variant="ghost" size="sm" onClick={async () => { await fetch(`/api/keys/${item.id}`, { method: "DELETE" }); setNotice("Removed"); }}>Remove</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type { Choice };
