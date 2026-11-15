"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/bits";

type Diagnostic = { file: string; line: number; column: number; message: string };
type RunResult = { decision: string; output: string; diagnostics: Diagnostic[]; proposal: string; port: number | null; loop: "green" | "again" | "ask"; code?: number };

function gates() {
  return {
    ...(localStorage.getItem("kibotai-terminal") === "deny" ? { "x-kibotai-terminal": "deny" } : {}),
    ...(localStorage.getItem("kibotai-project-folders") === "deny" ? { "x-kibotai-project-folders": "deny" } : {}),
  };
}

export function TerminalPanel({ projectId, root }: { projectId: string; root: string }) {
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<{ writeln: (text: string) => void; dispose: () => void } | null>(null);
  const [command, setCommand] = useState("npm test");
  const [pending, setPending] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let disposed = false;
    void import("@xterm/xterm").then(({ Terminal }) => {
      if (disposed || !host.current) return;
      const next = new Terminal({ convertEol: true, fontSize: 13, theme: { background: "#111827", foreground: "#f9fafb" } });
      next.open(host.current);
      next.writeln(`Project ${root}`);
      next.writeln("Read-only commands such as npm test can run inside this folder. Everything else asks first.");
      term.current = next;
    });
    return () => { disposed = true; term.current?.dispose(); };
  }, [root]);

  async function run(approved = false, iteration = 1) {
    if (paused) return;
    const response = await fetch("/api/terminal", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...gates() },
      body: JSON.stringify({ projectId, command, approved, iteration }),
    });
    const body = (await response.json()) as RunResult & { error?: string };
    if (!response.ok) {
      term.current?.writeln(body.error || "Terminal refused the command.");
      return;
    }
    if (body.decision === "ask") {
      setPending(command);
      term.current?.writeln("Approval required.");
      return;
    }
    setPending(null);
    setResult(body);
    term.current?.writeln(body.output || "(no output)");
    if (body.loop === "again" && iteration < 3 && body.diagnostics?.length) {
      term.current?.writeln(`Iteration ${iteration} failed. Showing the error before another run.`);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <div ref={host} className="h-64 overflow-hidden rounded-[var(--radius-card)] border border-line bg-[#111827] p-2" />
      <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void run(false, 1); }}>
        <TextInput aria-label="Command" value={command} onChange={(event) => setCommand(event.target.value)} className="min-w-0 flex-1" />
        <Button type="submit">Run</Button>
        <Button type="button" variant="secondary" onClick={() => setPaused((value) => !value)}>{paused ? "Resume" : "Pause"}</Button>
        <Button type="button" variant="danger" onClick={() => { setPaused(true); term.current?.writeln("Killed. Unpause to type again."); }}>Kill</Button>
      </form>
      {pending ? (
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <p className="font-medium">Approve this command?</p>
          <p className="mt-1 font-mono text-sm">{pending}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={() => void run(true, 1)}>Approve once</Button>
            <Button size="sm" variant="secondary" onClick={() => setPending(null)}>Deny</Button>
          </div>
        </div>
      ) : null}
      {result?.diagnostics?.map((item) => (
        <button type="button" key={`${item.file}:${item.line}`} className="block w-full rounded-[var(--radius-control)] border border-line px-3 py-2 text-left text-sm" onClick={() => term.current?.writeln(`${item.file}:${item.line}`)}>
          {item.file}:{item.line}:{item.column} {item.message}
        </button>
      ))}
      {result?.proposal ? <pre className="overflow-auto rounded-[var(--radius-card)] border border-line bg-sidebar p-3 text-xs">{result.proposal}</pre> : null}
      {result?.port ? <p className="text-sm">Dev server on port {result.port}. <a className="underline" href={`http://127.0.0.1:${result.port}`}>Open preview</a></p> : null}
      {result?.loop === "ask" ? <p className="text-sm text-muted">Stopped after the iteration cap. Change the command or approve a fix before running again.</p> : null}
    </div>
  );
}
