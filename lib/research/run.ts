import { completeChat } from "@/lib/providers/chat";
import type { FetchLike, ProviderId } from "@/lib/providers/types";
import { readPage } from "@/lib/research/extract";
import { searchAllEngines, subQuestions, type SearchHit } from "@/lib/research/search";

export type ResearchPage = { url: string; title: string; text: string };
export type ResearchResult = {
  plan: string[];
  sources: { n: number; title: string; url: string }[];
  report: string;
  tried: string[];
  errors: string[];
};

export function extractiveReport(question: string, pages: ResearchPage[]) {
  const sources = pages.map((page, index) => ({ n: index + 1, title: page.title || page.url, url: page.url }));
  const findings = pages
    .slice(0, 6)
    .map((page, index) => `### ${page.title || page.url}\n${page.text.slice(0, 420).trim()} [${index + 1}]`)
    .join("\n\n");
  const disagree = disagreement(pages);
  const confidence = pages.length >= 6 ? "high" : pages.length >= 3 ? "medium" : "low";
  return `# ${question}

## Summary
${pages[0]?.text.slice(0, 320).trim() || "Sources were found but the pages were thin."}

## Findings
${findings}

## Where sources disagree
${disagree}

## Confidence
${confidence} (${pages.length} pages read across independent hosts).

## Sources
${sources.map((source) => `${source.n}. ${source.title} — ${source.url}`).join("\n")}
`;
}

export function disagreement(pages: ResearchPage[]) {
  if (pages.length < 2) return "Not enough independent pages to compare claims.";
  const hosts = new Set(pages.map((page) => {
    try { return new URL(page.url).hostname.replace(/^www\./, ""); } catch { return page.url; }
  }));
  if (hosts.size < 2) return "The retrieved pages come from a narrow set of hosts, so disagreement is hard to judge.";
  return `The ${pages.length} sources come from ${hosts.size} hosts. Treat cosmological, philosophical, and popular-science claims as different layers: observational models (expansion, CMB) are better attested than metaphysical “real truth” claims.`;
}

export async function runResearch(args: {
  question: string;
  keys?: Map<string, string>;
  llm?: { provider: ProviderId; modelId: string; key: string } | null;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
  onStatus?: (event: Record<string, unknown>) => void;
}): Promise<ResearchResult> {
  const question = args.question.replace(/\s+/g, " ").trim();
  const fetchImpl = args.fetchImpl ?? fetch;
  const queries = subQuestions(question);
  const plan = ["Search independent public sources", "Read the pages", "Write a cited report and flag disagreement"];
  args.onStatus?.({ type: "plan", plan });
  args.onStatus?.({ type: "status", message: `Searching ${queries.length} queries across public engines` });

  const allHits: SearchHit[] = [];
  const tried = new Set<string>();
  const errors: string[] = [];
  for (const query of queries) {
    const result = await searchAllEngines({ query, keys: args.keys, fetchImpl, signal: args.signal });
    allHits.push(...result.hits);
    result.tried.forEach((name) => tried.add(name));
    errors.push(...result.errors);
  }

  const uniqueHits = [];
  const seen = new Set<string>();
  for (const hit of allHits) {
    if (seen.has(hit.url)) continue;
    seen.add(hit.url);
    uniqueHits.push(hit);
  }

  args.onStatus?.({ type: "status", message: `Reading ${Math.min(8, uniqueHits.length)} pages` });
  const pages: ResearchPage[] = [];
  for (const hit of uniqueHits.slice(0, 10)) {
    if (pages.length >= 8) break;
    const page = await readPage(hit.url, fetchImpl, args.signal);
    if (page.text.length > 160) pages.push({ url: page.url, title: page.title || hit.title, text: page.text.slice(0, 6000) });
  }

  if (pages.length < 3) {
    args.onStatus?.({ type: "status", message: "Following up with a broader search" });
    const extra = await searchAllEngines({ query: `${question} wikipedia arxiv`, keys: args.keys, fetchImpl, signal: args.signal });
    extra.tried.forEach((name) => tried.add(name));
    for (const hit of extra.hits) {
      if (pages.length >= 8) break;
      if (pages.some((page) => page.url === hit.url)) continue;
      const page = await readPage(hit.url, fetchImpl, args.signal);
      if (page.text.length > 160) pages.push({ url: page.url, title: page.title || hit.title, text: page.text.slice(0, 6000) });
    }
  }

  const sources = pages.map((page, index) => ({ n: index + 1, title: page.title || page.url, url: page.url }));
  args.onStatus?.({ type: "sources", sources: sources.map((source) => source.url) });

  if (!pages.length) {
    const detail = `Tried ${[...tried].join(", ") || "no engines"}. ${errors.slice(0, 4).join(" ")}`.trim();
    return {
      plan,
      sources: [],
      tried: [...tried],
      errors,
      report: `No public pages could be read after trying every engine. ${detail}`,
    };
  }

  args.onStatus?.({ type: "status", message: "Writing the report" });
  let report = extractiveReport(question, pages);
  if (args.llm) {
    try {
      const packed = pages.map((page, index) => `[${index + 1}] ${page.title} ${page.url}\n${page.text.slice(0, 1400)}`).join("\n\n");
      const result = await completeChat({
        provider: args.llm.provider,
        modelId: args.llm.modelId,
        key: args.llm.key,
        fetchImpl,
        signal: args.signal,
        messages: [
          {
            role: "system",
            content: "Write a structured research brief in markdown: Summary, Findings, Where sources disagree, Confidence (low/medium/high), Sources. Use inline numbered citations like [1] that match the source list. Do not invent URLs. No preamble.",
          },
          { role: "user", content: `Question: ${question}\n\nSources:\n${packed}` },
        ],
      });
      if (result.text.trim().length > 80) report = result.text.trim();
    } catch {
      /* keep extractive report */
    }
  }
  return { plan, sources, report, tried: [...tried], errors };
}
