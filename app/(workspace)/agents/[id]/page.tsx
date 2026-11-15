"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Mascot } from "@/components/mascot/mascot";
import { defaultMascot, type MascotConfig, type MascotState } from "@/lib/mascot";
import { readEventStream } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/bits";
import { Select } from "@/components/ui/select";
import { ErrorBanner } from "@/components/ui/status";
import { AgentFeed } from "@/components/assistant/feed";
import { SkillChips } from "@/components/skills/chips";
import { AgentTerminal } from "@/components/terminal/agent-terminal";
import { advanceSteps, instantTurn, withVerified, type FeedCard } from "@/lib/assistant/cards";
import { errorCodeFromStatus } from "@/lib/ui/errors";

export default function AgentPage() {
  const params = useParams<{ id: string }>();
  const [name, setName] = useState("Agent");
  const [mascot, setMascot] = useState<MascotConfig>(defaultMascot(1));
  const [state, setState] = useState<MascotState>("idle");
  const [text, setText] = useState("");
  const [cards, setCards] = useState<FeedCard[]>([]);
  const [skills, setSkills] = useState<{ id: string; title: string }[]>([]);
  const [problem, setProblem] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>();
  const [memories, setMemories] = useState<string[]>([]);
  const [memory, setMemory] = useState("");
  const [cron, setCron] = useState("0 9 * * 1");
  const [routine, setRoutine] = useState("");
  const [kind, setKind] = useState("cron");
  const [watch, setWatch] = useState("");
  const [quiet, setQuiet] = useState(false);

  useEffect(() => {
    void fetch("/api/agents").then((response) => response.json()).then((body) => {
      const agent = (body.agents ?? []).find((item: { id: string }) => item.id === params.id);
      if (agent) {
        setName(agent.name);
        setMascot(agent.mascot);
        setMemories((agent.memories ?? []).map((item: { content: string }) => item.content));
      }
    });
  }, [params.id]);

  async function send() {
    const content = text;
    setCards((current) => [...current, ...instantTurn(content)]);
    setText("");
    setProblem("");
    setState("thinking");
    try {
      const response = await fetch(`/api/agents/${params.id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, conversationId }) });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "" }));
        setProblem(errorCodeFromStatus(response.status, String(body.error ?? "")));
        setState("error");
        return;
      }
      let answer = "";
      let serverVerified = false;
      await readEventStream(response, (event) => {
        if (event.type === "ready" && typeof event.conversationId === "string") setConversationId(event.conversationId);
        if (event.type === "state") setState(event.state as MascotState);
        if (event.type === "skills" && Array.isArray(event.skills)) setSkills(event.skills as { id: string; title: string }[]);
        if (event.type === "ack") setCards((current) => [...current, { id: `srv-ack-${current.length}`, kind: "ack", text: String(event.text) }]);
        if (event.type === "plan") setCards((current) => [...advanceSteps(current, "plan"), { id: `plan-${current.length}`, kind: "milestone", text: `Plan: ${event.text}` }]);
        if (event.type === "milestone") setCards((current) => [...advanceSteps(current, "act"), { id: `mile-${current.length}`, kind: "milestone", text: String(event.text) }]);
        if (event.type === "verify") {
          serverVerified = event.ok === true;
          setCards((current) => [...current, { id: `verify-${current.length}`, kind: "milestone", text: event.ok ? `Verified: ${event.note}` : `Not verified: ${event.note}` }]);
        }
        if (event.type === "delegation") setCards((current) => [...current, { id: `mile-${current.length}`, kind: "milestone", text: `Asked ${event.to}: ${event.task}` }]);
        if (event.type === "delta") answer = String(event.text);
      });
      setCards((current) => withVerified(current, serverVerified, answer || "No reply was verified."));
      setState("idle");
    } catch {
      setProblem("offline");
      setState("error");
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-4 py-6">
      <header className="flex items-center gap-3"><Mascot config={mascot} state={state} size={72} label={name} /><div><h1 className="text-2xl font-medium">{name}</h1><p className="text-sm text-muted capitalize">{state}</p></div></header>
      <div className="mt-4">{problem ? <ErrorBanner code={problem as "offline" | "server" | "not_found" | "rate_limit" | "invalid_key" | "provider_down" | "permission_denied"} onRetry={() => void send()} /> : null}<SkillChips skills={skills} /><div className="mt-3"><AgentFeed cards={cards} onChange={setCards} /></div></div>
      <section className="mt-6 rounded-[20px] border border-line p-4">
        <h2 className="font-medium">Memory</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted">{memories.map((item) => <li key={item}>{item}</li>)}</ul>
        <form className="mt-2 flex gap-2" onSubmit={async (event) => { event.preventDefault(); await fetch(`/api/agents/${params.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memory }) }); setMemories((current) => [memory, ...current]); setMemory(""); }}>
          <TextInput aria-label="Remember" value={memory} onChange={(event) => setMemory(event.target.value)} className="flex-1 rounded-full" placeholder="Remember that…" />
          <Button variant="secondary" type="submit">Save</Button>
        </form>
      </section>
      <section className="mt-4 rounded-[20px] border border-line p-4">
        <h2 className="font-medium">Routine</h2>
        <p className="text-xs text-muted">Cron, or a webhook, email, file, or site watch. A routine never approves a tool by itself. Quiet watches stay silent when the fingerprint is unchanged.</p>
        <form className="mt-2 grid gap-2" onSubmit={async (event) => { event.preventDefault(); const response = await fetch(`/api/agents/${params.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ routine: { kind, cron, prompt: routine, watch, quiet, path: watch, from: watch, url: watch } }) }); if (!response.ok) { const body = await response.json(); setProblem(errorCodeFromStatus(response.status, body.error || "")); } else { setCards((current) => [...current, { id: `routine-${current.length}`, kind: "routine", when: kind === "cron" ? cron : `${kind} ${watch}`, prompt: routine }]); setRoutine(""); } }}>
          <Select label="Trigger" value={kind} onValueChange={setKind} options={["cron", "webhook", "email", "file", "site"].map((item) => ({ value: item, label: item }))} />
          {kind === "cron" ? <TextInput aria-label="Cron" value={cron} onChange={(event) => setCron(event.target.value)} /> : <TextInput aria-label="Watch" value={watch} onChange={(event) => setWatch(event.target.value)} placeholder="Path, sender, or URL" />}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quiet} onChange={(event) => setQuiet(event.target.checked)} /> Quiet when unchanged</label>
          <TextInput aria-label="Routine prompt" value={routine} onChange={(event) => setRoutine(event.target.value)} placeholder="What should run when this fires?" />
          <Button type="submit" className="justify-self-start">Schedule</Button>
        </form>
      </section>
      <AgentTerminal />
      <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label className="sr-only" htmlFor="agent-prompt">Message {name}</label>
        <TextInput id="agent-prompt" value={text} onChange={(event) => setText(event.target.value)} className="h-12 flex-1 rounded-full" placeholder={`Message ${name}`} />
        <Button type="submit" variant="emerald" size="lg">Send</Button>
      </form>
    </div>
  );
}
