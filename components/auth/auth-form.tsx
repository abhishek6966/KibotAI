"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/bits";

type KnownAccount = { id: string; name: string; email: string };

const ACCOUNT_KEY = "kibotai-accounts";

function readKnown(): KnownAccount[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "[]") as KnownAccount[];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.id && item.email && !("password" in item)) : [];
  } catch {
    return [];
  }
}

function writeKnown(accounts: KnownAccount[]) {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(accounts.map(({ id, name, email }) => ({ id, name, email }))));
}

export function AuthForm({ mode, demoEmail, demoPassword }: { mode: "login" | "signup"; demoEmail?: string; demoPassword?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [remember, setRemember] = useState(true);
  const [accounts, setAccounts] = useState<KnownAccount[]>([]);
  const [picked, setPicked] = useState<KnownAccount | null>(null);
  const [other, setOther] = useState(false);

  useEffect(() => {
    if (mode !== "login") return;
    const local = readKnown();
    setAccounts(local);
    void fetch("/api/auth/accounts").then((response) => response.json()).then((body: { accounts?: KnownAccount[] }) => {
      const remote = (body.accounts ?? []).filter((item) => item.id && item.email);
      if (remote.length) {
        writeKnown(remote);
        setAccounts(remote);
      }
    }).catch(() => undefined);
  }, [mode]);

  function continueHome(body: { onboarded?: boolean; id?: string; name?: string; email?: string }) {
    if (mode === "login" && remember && body.id && body.email) {
      const next = [{ id: body.id, name: body.name || body.email, email: body.email }, ...readKnown().filter((item) => item.id !== body.id)].slice(0, 8);
      writeKnown(next);
    }
    router.push(body.onboarded === false ? "/onboarding" : "/home");
    router.refresh();
  }

  async function resume(account: KnownAccount) {
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/resume", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: account.id }) });
    const body = (await response.json()) as { error?: string; onboarded?: boolean; id?: string; name?: string; email?: string };
    setPending(false);
    if (!response.ok) {
      setPicked(account);
      setOther(true);
      setError(body.error || "Enter the password for this account.");
      return;
    }
    continueHome(body);
  }

  async function forget(account: KnownAccount) {
    setAccounts((current) => current.filter((item) => item.id !== account.id));
    writeKnown(readKnown().filter((item) => item.id !== account.id));
    await fetch("/api/auth/forget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: account.id }) }).catch(() => undefined);
  }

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
        remember: mode === "login" ? remember : undefined,
      }),
    });
    const body = (await response.json()) as { error?: string; onboarded?: boolean; id?: string; name?: string; email?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error || "Could not continue.");
      return;
    }
    continueHome(body);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-[24px] border border-line bg-surface p-8 shadow-[var(--shadow)]">
        <Logo />
        <h1 className="mt-6 text-2xl font-medium">{mode === "login" ? `Sign in to ${brand.name}` : "Create your workspace"}</h1>
        <p className="mt-1 text-sm text-muted">Your keys stay encrypted on this machine.</p>
        {mode === "login" && accounts.length && !other ? (
          <ul className="mt-6 grid gap-2">
            {accounts.map((account) => (
              <li key={account.id} className="flex items-center gap-2">
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-line px-3 py-2 text-left hover:bg-sidebar" onClick={() => void resume(account)}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm text-white">{(account.name || account.email).slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{account.name || account.email}</span>
                    <span className="block truncate text-xs text-muted">{account.email}</span>
                  </span>
                </button>
                <button type="button" className="text-xs text-muted underline" onClick={() => void forget(account)}>Remove</button>
              </li>
            ))}
            <li><button type="button" className="text-sm underline" onClick={() => setOther(true)}>Use another account</button></li>
          </ul>
        ) : null}
        <div className={`mt-6 grid gap-4 ${mode === "login" && accounts.length && !other ? "hidden" : ""}`}>
          {mode === "signup" ? <Field label="Name"><TextInput name="name" required autoComplete="name" /></Field> : null}
          <Field label="Email" error={error || undefined}><TextInput key={picked?.email || "email"} name="email" type="email" required autoComplete="email" defaultValue={picked?.email || demoEmail} /></Field>
          <Field label="Password" hint={mode === "signup" ? "At least 8 characters." : undefined}><TextInput name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} defaultValue={mode === "login" && !picked ? demoPassword : undefined} /></Field>
          {mode === "login" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="remember" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Remember me on this device</label> : null}
          <Button type="submit" disabled={pending}>{pending ? "Working…" : mode === "login" ? "Sign in" : "Create account"}</Button>
          {mode === "login" && other && accounts.length ? <button type="button" className="text-sm text-muted underline" onClick={() => { setOther(false); setPicked(null); setError(""); }}>Back to saved accounts</button> : null}
        </div>
        {mode === "login" && demoEmail ? <p className="mt-4 text-xs text-muted">Seeded workspace: {demoEmail}{demoPassword ? ` / ${demoPassword}` : ""}</p> : null}
        <p className="mt-4 text-sm text-muted">{mode === "login" ? <Link href="/signup" className="underline">Create an account</Link> : <Link href="/login" className="underline">Already have one</Link>}</p>
        <Link href="/" className="mt-4 inline-block text-sm text-muted underline underline-offset-4 hover:text-ink">Back to home</Link>
      </form>
    </main>
  );
}
