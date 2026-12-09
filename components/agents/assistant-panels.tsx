"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function RunTimeline({ steps }: { steps: { id: string; title: string; status: string }[] }) {
  return (
    <ol className="space-y-2" aria-label="Run timeline">
      {steps.map((step, index) => (
        <li key={step.id} className="flex items-start gap-3 rounded-2xl border border-line bg-surface px-3 py-2">
          <span className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-sidebar text-xs">{index + 1}</span>
          <div>
            <p className="text-sm font-medium">{step.title}</p>
            <p className="text-xs text-muted">{step.status}</p>
          </div>
        </li>
      ))}
      {!steps.length ? <li className="text-sm text-muted">No steps yet. A running agent writes a checkpoint after each step.</li> : null}
    </ol>
  );
}

export function ApprovalCard({ description, onDecide }: { description: string; onDecide?: (decision: "approve" | "deny") => void }) {
  const [decision, setDecision] = useState("");
  return (
    <article className="rounded-2xl border border-amber/40 bg-amber-soft/40 p-4" role="region" aria-label="Approval">
      <p className="text-sm font-medium">Approval needed</p>
      <p className="mt-1 text-sm">{description}</p>
      <div className="mt-3 flex gap-2">
        <Button type="button" size="sm" onClick={() => { setDecision("Approved"); onDecide?.("approve"); }}>Approve</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => { setDecision("Denied"); onDecide?.("deny"); }}>Deny</Button>
      </div>
      {decision ? <p className="mt-2 text-xs text-muted">{decision}. The audit log keeps this decision.</p> : null}
    </article>
  );
}

export function MemoryPanel({ rows, onForget }: { rows: { id: string; content: string; scope: string; kind: string }[]; onForget?: (id: string) => void }) {
  return (
    <ul className="space-y-2" aria-label="Memory">
      {rows.map((row) => (
        <li key={row.id} className="rounded-2xl border border-line bg-surface px-3 py-2">
          <p className="text-xs uppercase text-muted">{row.scope} · {row.kind}</p>
          <p className="text-sm">{row.content}</p>
          <button type="button" className="mt-1 text-xs underline" onClick={() => onForget?.(row.id)}>Forget</button>
        </li>
      ))}
      {!rows.length ? <li className="text-sm text-muted">No saved facts yet.</li> : null}
    </ul>
  );
}

export function ParallelBoard({ lanes }: { lanes: { agent: string; text: string; issues: string[] }[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2" aria-label="Collaboration">
      {lanes.map((lane) => (
        <article key={lane.agent} className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-sm font-medium">{lane.agent}</p>
          <p className="mt-1 text-sm">{lane.text}</p>
          {lane.issues.length ? <p className="mt-2 text-xs text-danger">{lane.issues.join(" ")}</p> : <p className="mt-2 text-xs text-muted">Reviewer found no issue.</p>}
        </article>
      ))}
    </div>
  );
}

export function ProviderResults({ rows }: { rows: { kind: string; ok: boolean; detail: string }[] }) {
  return (
    <ul className="space-y-2" aria-label="Provider tests">
      {rows.map((row) => (
        <li key={row.kind} className="flex items-center justify-between rounded-2xl border border-line px-3 py-2 text-sm">
          <span>{row.kind}</span>
          <span className={row.ok ? "text-emerald" : "text-danger"}>{row.ok ? "Pass" : "Fail"} · {row.detail}</span>
        </li>
      ))}
    </ul>
  );
}
