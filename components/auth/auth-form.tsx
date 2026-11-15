"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/bits";

export function AuthForm({ mode, demoEmail, demoPassword }: { mode: "login" | "signup"; demoEmail?: string; demoPassword?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const response = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: data.get("name"),
        email: data.get("email"),
        password: data.get("password"),
      }),
    });
    const body = (await response.json()) as { error?: string; onboarded?: boolean };
    setPending(false);
    if (!response.ok) {
      setError(body.error || "Could not continue.");
      return;
    }
    router.push(body.onboarded === false ? "/onboarding" : "/home");
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-[24px] border border-line bg-surface p-8 shadow-[var(--shadow)]">
        <Logo />
        <h1 className="mt-6 text-2xl font-medium">{mode === "login" ? `Sign in to ${brand.name}` : "Create your workspace"}</h1>
        <p className="mt-1 text-sm text-muted">Your keys stay encrypted on this machine.</p>
        <div className="mt-6 grid gap-4">
          {mode === "signup" ? <Field label="Name"><TextInput name="name" required autoComplete="name" /></Field> : null}
          <Field label="Email" error={error || undefined}><TextInput name="email" type="email" required autoComplete="email" defaultValue={demoEmail} /></Field>
          <Field label="Password" hint={mode === "signup" ? "At least 8 characters." : undefined}><TextInput name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} defaultValue={mode === "login" ? demoPassword : undefined} /></Field>
          <Button type="submit" disabled={pending}>{pending ? "Working…" : mode === "login" ? "Sign in" : "Create account"}</Button>
        </div>
        {mode === "login" && demoEmail ? <p className="mt-4 text-xs text-muted">Seeded workspace: {demoEmail}{demoPassword ? ` / ${demoPassword}` : ""}</p> : null}
        <p className="mt-4 text-sm text-muted">{mode === "login" ? <Link href="/signup" className="underline">Create an account</Link> : <Link href="/login" className="underline">Already have one</Link>}</p>
        <Link href="/" className="mt-4 inline-block text-sm text-muted underline underline-offset-4 hover:text-ink">Back to home</Link>
      </form>
    </main>
  );
}
