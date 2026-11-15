"use client";

import { useEffect, useState } from "react";
import { Mascot } from "@/components/mascot/mascot";
import type { MascotConfig, MascotState } from "@/lib/mascot";
import { readEventStream } from "@/lib/client";

type Agent = { id: string; name: string; mascot: MascotConfig };

export default function TeamPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [goal, setGoal] = useState("");
  const [feed, setFeed] = useState<{ id: string; name: string; state: MascotState; text: string; mascot?: MascotConfig }[]>([]);
  const [error, setError] = useState("");

  useEffect(() => { void fetch("/api/agents").then((r) => r.json()).then((body) => setAgents(body.agents ?? [])); }, []);

  async function run() {
    setFeed([]);
    setError("");
    try {
      const response = await fetch("/api/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal, agentIds: picked }) });
      await readEventStream(response, (event) => {
        if (event.type === "agent") {
          const agent = agents.find((item) => item.id === event.agentId);
          setFeed((current) => [...current, { id: String(event.agentId), name: String(event.name), state: event.state as MascotState, text: String(event.text), mascot: agent?.mascot }]);
        }
        if (event.type === "done") setFeed((current) => [...current, { id: "done", name: "Coordinator", state: "success", text: String(event.result) }]);
        if (event.type === "error") setError(String(event.message ?? "Team run failed."));
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Team run failed.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-medium">Team</h1>
      <p className="text-muted">Hand a goal to several agents and watch the split.</p>
      <ul className="mt-4 space-y-2">{agents.map((agent) => <li key={agent.id}><label className="flex items-center gap-3"><input type="checkbox" checked={picked.includes(agent.id)} onChange={() => setPicked((current) => current.includes(agent.id) ? current.filter((id) => id !== agent.id) : [...current, agent.id])} />{agent.mascot ? <Mascot config={agent.mascot} size={36} /> : null}{agent.name}</label></li>)}</ul>
      <form className="mt-4" onSubmit={(event) => { event.preventDefault(); void run(); }}>
        <label className="sr-only" htmlFor="goal">Goal</label>
        <textarea id="goal" value={goal} onChange={(event) => setGoal(event.target.value)} className="min-h-24 w-full rounded-[20px] border border-line p-3" placeholder="What should the team do?" />
        <button type="submit" className="mt-2 h-11 rounded-full bg-ink px-4 text-white">Run</button>
      </form>
      {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
      <ol className="mt-6 space-y-3">{feed.map((item, index) => <li key={`${item.id}-${index}`} className="flex gap-3 rounded-2xl border border-line p-3">{item.mascot ? <Mascot config={item.mascot} state={item.state} size={48} /> : null}<div><p className="text-sm font-medium">{item.name}</p><p className="text-sm text-muted">{item.text}</p></div></li>)}</ol>
    </div>
  );
}
