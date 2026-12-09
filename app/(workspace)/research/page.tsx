"use client";

import { useState } from "react";
import { readEventStream } from "@/lib/client";
import { SkillChips, skillPrefHeader } from "@/components/skills/chips";
import { Button } from "@/components/ui/button";
import { Card, Composer, ComposerField } from "@/components/ui/bits";
import { StudioHero } from "@/components/studios/hero";

export default function ResearchPage() {
  const [question, setQuestion] = useState("");
  const [plan, setPlan] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [report, setReport] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [skills, setSkills] = useState<{ id: string; title: string }[]>([]);

  async function run() {
    setPlan([]);
    setSources([]);
    setReport("");
    setStatus("Planning…");
    setPending(true);
    try {
      const response = await fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json", ...skillPrefHeader() }, body: JSON.stringify({ question }) });
      await readEventStream(response, (event) => {
        if (event.type === "plan") setPlan(event.plan as string[]);
        if (event.type === "sources") setSources(event.sources as string[]);
        if (event.type === "skills" && Array.isArray(event.skills)) setSkills(event.skills as { id: string; title: string }[]);
        if (event.type === "status") setStatus(String(event.message || ""));
        if (event.type === "report") {
          setReport(String(event.report));
          setStatus("");
        }
      });
    } catch (error) {
      setReport(error instanceof Error ? error.message : "Research failed.");
      setStatus("");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="pb-10">
      <StudioHero scene="research" title="Deep research" subtitle="Public sources are searched, pages are read, then a cited note. No paid search key is required.">
        <form onSubmit={(event) => { event.preventDefault(); void run(); }}>
          <Composer className="p-3">
            <label className="sr-only" htmlFor="research">Question</label>
            <ComposerField id="research" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="what is universe real truth" />
            <div className="flex justify-end px-2 pb-1"><Button type="submit" disabled={pending}>{pending ? "Researching…" : "Research"}</Button></div>
          </Composer>
        </form>
      </StudioHero>
      <div className="mx-auto mt-6 max-w-3xl space-y-4 px-4">
        <SkillChips skills={skills} />
        {status ? <p className="text-sm text-muted" role="status">{status}</p> : null}
        {plan.length ? <Card><ol className="list-decimal pl-5 text-sm">{plan.map((item) => <li key={item}>{item}</li>)}</ol></Card> : null}
        {sources.length ? <Card><p className="mb-2 text-xs font-medium uppercase text-muted">Sources</p><ul className="space-y-1 text-sm">{sources.map((source) => <li key={source}><a className="underline" href={source}>{source}</a></li>)}</ul></Card> : null}
        {report ? <Card><article className="whitespace-pre-wrap text-sm">{report}</article></Card> : null}
      </div>
    </div>
  );
}
