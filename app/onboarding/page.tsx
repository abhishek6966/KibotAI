"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { brand } from "@/lib/brand";
import { detectPrefix } from "@/lib/providers/detect";
import { Button } from "@/components/ui/button";
import { Field, TextArea } from "@/components/ui/bits";

export default function OnboardingPage() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const guess = key.trim() ? detectPrefix(key) : null;

  async function save() {
    setPending(true);
    setMessage("");
    const response = await fetch("/api/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
    const body = await response.json();
    setPending(false);
    if (!response.ok) {
      setMessage(body.error || "That key was not accepted.");
      return;
    }
    router.push("/home");
    router.refresh();
  }

  async function skip() {
    await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ onboarded: true }) });
    router.push("/home");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4">
      <h1 className="text-3xl font-medium">Add a provider key</h1>
      <p className="mt-2 text-muted">{brand.name} reads the key shape, checks it live, and assigns the best real model to each job. You can skip and do this later.</p>
      <div className="mt-6">
        <Field label="API key" hint={guess ? `Looks like ${guess === "ambiguous" ? "more than one provider — we will probe" : guess}.` : "Paste any key. It is encrypted before it is stored."}>
          <TextArea value={key} onChange={(event) => setKey(event.target.value)} rows={4} autoComplete="off" spellCheck={false} />
        </Field>
      </div>
      {message ? <p className="mt-3 text-sm text-danger" role="alert">{message}</p> : null}
      <div className="mt-4 flex gap-2">
        <Button type="button" disabled={pending || key.trim().length < 8} onClick={() => void save()}>{pending ? "Checking…" : "Check and save"}</Button>
        <Button type="button" variant="ghost" onClick={() => void skip()}>Skip for now</Button>
      </div>
    </main>
  );
}
