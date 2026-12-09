"use client";

import { useState } from "react";
import { ApprovalCard, MemoryPanel, ParallelBoard, ProviderResults, RunTimeline } from "@/components/agents/assistant-panels";
import { reviewOutputs } from "@/lib/agents/parallel";
import { Button } from "@/components/ui/button";

const KINDS = ["llm", "image", "embeddings", "tts", "stt"] as const;

export function ActivityClient({
  runs,
  approvals,
  memories,
  inbox,
}: {
  runs: { id: string; agentId: string; goal: string; status: string; step: number; completed: string[]; scratchpad: string }[];
  approvals: { id: string; description: string }[];
  memories: { id: string; content: string; scope: string; kind: string }[];
  inbox: { id: string; title: string; body: string }[];
}) {
  const run = runs[0];
  const [memoryRows, setMemoryRows] = useState(memories);
  const [probes, setProbes] = useState<{ kind: string; ok: boolean; detail: string }[]>([]);
  const [busy, setBusy] = useState("");
  const lanes = reviewOutputs(run?.goal || "the task", [
    { agent: "Researcher", text: run?.scratchpad?.split("\n")[0] || "Gathered the sources that were actually fetched." },
    { agent: "Reviewer", text: run?.status === "needs-input" ? "The draft decreased confidence and also increased it." : "The draft matches the goal and leaves unknown figures as [placeholder]." },
  ]);

  async function testKind(kind: string) {
    setBusy(kind);
    const response = await fetch("/api/providers/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const body = await response.json();
    setProbes((current) => [...current.filter((row) => row.kind !== kind), body]);
    setBusy("");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <header>
        <h1 className="text-3xl font-medium">Agent activity</h1>
        <p className="mt-1 text-sm text-muted">Runs keep their last checkpoint. Pause and cancel do not drop the trail.</p>
      </header>
      <section>
        <h2 className="text-lg font-medium">Run timeline</h2>
        <p className="mb-3 text-sm text-muted">{run ? `${run.goal} · ${run.status} · step ${run.step}` : "No run is stored yet."}</p>
        {run ? (
          <div className="mb-3 flex gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => void fetch(`/api/agents/${run.agentId}/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pause" }) })}>Pause</Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => void fetch(`/api/agents/${run.agentId}/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resume" }) })}>Resume</Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => void fetch(`/api/agents/${run.agentId}/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel" }) })}>Cancel</Button>
          </div>
        ) : null}
        <RunTimeline steps={(run?.completed ?? []).map((id, index) => ({ id, title: id, status: index === (run?.completed.length ?? 0) - 1 ? run?.status || "done" : "done" }))} />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-medium">Approval</h2>
        {approvals[0] ? <ApprovalCard description={approvals[0].description} /> : <ApprovalCard description="Send the summary to the outside address. This stays paused until you approve or deny it." />}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-medium">Memory</h2>
        <MemoryPanel rows={memoryRows} onForget={(id) => setMemoryRows((rows) => rows.filter((row) => row.id !== id))} />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-medium">Parallel collaboration</h2>
        <ParallelBoard lanes={lanes} />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-medium">Provider connection</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          {KINDS.map((kind) => (
            <Button key={kind} type="button" size="sm" variant="secondary" disabled={busy === kind} onClick={() => void testKind(kind)}>
              {busy === kind ? "Testing…" : `Test ${kind}`}
            </Button>
          ))}
        </div>
        <ProviderResults rows={probes} />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-medium">Inbox</h2>
        <ul className="space-y-2">
          {inbox.map((note) => (
            <li key={note.id} className="rounded-2xl border border-line px-3 py-2 text-sm"><span className="font-medium">{note.title}.</span> {note.body}</li>
          ))}
          {!inbox.length ? <li className="text-sm text-muted">Finished jobs and routines land here, including when the window is closed.</li> : null}
        </ul>
      </section>
    </div>
  );
}
