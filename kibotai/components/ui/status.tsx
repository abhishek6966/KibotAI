"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ERRORS, logError, type ErrorCode } from "@/lib/ui/errors";

export function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-medium text-ink">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function ErrorBanner({ code, detail, title, onRetry }: { code: ErrorCode; detail?: string; title?: string; onRetry?: () => void }) {
  const copy = ERRORS[code];
  useEffect(() => { logError(code, detail); }, [code, detail]);
  const href = code === "invalid_key" || code === "no_key" ? "/settings/keys" : code === "permission_denied" ? "/settings/profile" : code === "not_found" ? "/home" : undefined;
  return (
    <div role="alert" className="rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-ink">
      <p className="font-medium">{title || copy.title}</p>
      <p className="mt-1 text-muted">{detail || copy.body}</p>
      <p className="mt-2 font-mono text-xs text-muted">{copy.log}</p>
      <div className="mt-3">
        {href ? <Button size="sm" variant="secondary" asChild><Link href={href}>{copy.action}</Link></Button> : <Button size="sm" variant="secondary" onClick={onRetry}>{copy.action}</Button>}
      </div>
    </div>
  );
}

export function ErrorPage({ code, onRetry }: { code: ErrorCode; onRetry?: () => void }) {
  const copy = ERRORS[code];
  useEffect(() => { logError(code); }, [code]);
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-6">
      <p className="text-sm text-muted">KibotAI</p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight">{copy.title}</h1>
      <p className="mt-3 text-muted">{copy.body}</p>
      <p className="mt-4 font-mono text-xs text-muted">{copy.log}</p>
      <div className="mt-6 flex gap-2">
        {code === "not_found" ? <Button asChild><Link href="/home">{copy.action}</Link></Button> : <Button onClick={onRetry}>{copy.action}</Button>}
        <Button variant="secondary" asChild><Link href="/">Landing</Link></Button>
      </div>
    </main>
  );
}
