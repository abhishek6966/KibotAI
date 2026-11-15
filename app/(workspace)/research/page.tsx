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
  const [skills, setSkills] = useState<{ id: string; title: string }[]>([]);

  async function run() {
    setPlan([]); setSources([]); setReport("");
    const response = await fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json", ...skillPrefHeader() }, body: JSON.stringify({ question }) });
    await readEventStream(response, (event) => {
      if (event.type === "plan") setPlan(event.plan as string[]);
      if (event.type === "sources") setSources(event.sources as string[]);
      if (event.type === "skills" && Array.isArray(event.skills)) setSkills(event.skills as { id: string; title: string }[]);
      if (event.type === "report") setReport(String(event.report));
    });
  }

  return (
    <div className="pb-10">
      <StudioHero scene="research" title="Deep research" subtitle="Plan, search, read, then a cited note. Sources stay attached.">
        <form onSubmit={(event) => { event.preventDefault(); void run(); }}>
          <Composer className="p-3">
            <label className="sr-only" htmlFor="research">Question</label>
            <ComposerField id="research" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="How do washed-linen mills price a first run?" />
            <div className="flex justify-end px-2 pb-1"><Button type="submit">Research</Button></div>
          </Composer>
        </form>
      </StudioHero>
      <div className="mx-auto mt-6 max-w-3xl space-y-4 px-4">
        <SkillChips skills={skills} />
        {plan.length ? <Card><ol className="list-decimal pl-5 text-sm">{plan.map((item) => <li key={item}>{item}</li>)}</ol></Card> : null}
        {sources.length ? <Card><ul className="space-y-1 text-sm">{sources.map((source) => <li key={source}><a className="underline" href={source}>{source}</a></li>)}</ul></Card> : null}
        {report ? <Card><article className="whitespace-pre-wrap text-sm">{report}</article></Card> : null}
      </div>
    </div>
  );
}
