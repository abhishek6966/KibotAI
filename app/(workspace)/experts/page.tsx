"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mascot } from "@/components/mascot/mascot";
import type { MascotConfig } from "@/lib/mascot";

type Agent = { id: string; name: string; description: string; mascot: MascotConfig };
type Template = Agent & { key: string; instructions: string };

export default function ExpertsPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  useEffect(() => { void fetch("/api/agents").then((response) => response.json()).then((body) => { setTemplates(body.templates ?? []); setAgents(body.agents ?? []); }); }, []);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-end justify-between"><div><h1 className="text-3xl font-medium">Experts</h1><p className="text-muted">Start from a template, then keep the memory.</p></div><Link href="/team" className="text-sm underline">Open team</Link></div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((template) => (
          <article key={template.key} className="rounded-[24px] border border-line bg-surface p-4">
            <Mascot config={template.mascot} size={72} />
            <h2 className="mt-2 font-medium">{template.name}</h2>
            <p className="text-sm text-muted">{template.description}</p>
            <button type="button" className="mt-3 h-10 rounded-full bg-ink px-3 text-sm text-white" onClick={async () => { const response = await fetch("/api/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templateKey: template.key }) }); const body = await response.json(); router.push(`/agents/${body.id}`); }}>Use template</button>
          </article>
        ))}
      </div>
      <h2 className="mt-10 text-xl font-medium">Your agents</h2>
      <ul className="mt-3 space-y-2">{agents.map((agent) => <li key={agent.id}><Link href={`/agents/${agent.id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3"><Mascot config={agent.mascot} size={40} /><span>{agent.name}</span></Link></li>)}</ul>
    </div>
  );
}
