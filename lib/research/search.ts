import type { FetchLike } from "@/lib/providers/types";
import { canonicalUrl, decodeEntities } from "@/lib/research/extract";

export type SearchHit = { title: string; url: string; snippet: string; engine: string };

const UA = "KibotAIResearch/0.1 (+https://kibotai.app)";
const SEARX = ["https://searx.be/search", "https://search.sapti.me/search"];

export function tokenize(query: string) {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

const STOP = new Set(["the", "and", "for", "what", "why", "how", "are", "was", "with", "from", "that", "this", "real", "true"]);

export function subQuestions(question: string) {
  const clean = question.replace(/\s+/g, " ").trim();
  const unique = new Set<string>([clean, `${clean} scientific explanation`, `${clean} competing theories evidence`]);
  return [...unique];
}

export function rankHits(hits: SearchHit[], query: string) {
  const words = tokenize(query);
  const seen = new Set<string>();
  const scored = hits
    .map((hit) => {
      const url = canonicalUrl(hit.url);
      const hay = `${hit.title} ${hit.snippet} ${url}`.toLowerCase();
      let score = 0;
      for (const word of words) if (hay.includes(word)) score += 2;
      if (/\.edu|\.gov|wikipedia|arxiv|nih\.|stanford|nature\.com|sciencedirect/.test(url)) score += 5;
      if (/pinterest|facebook|instagram|tiktok|login/.test(url)) score -= 4;
      return { ...hit, url, score };
    })
    .filter((hit) => {
      if (!hit.url.startsWith("http") || seen.has(hit.url)) return false;
      seen.add(hit.url);
      return true;
    })
    .sort((a, b) => b.score - a.score);
  return scored;
}

export async function searchAllEngines(args: {
  query: string;
  keys?: Map<string, string>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<{ hits: SearchHit[]; tried: string[]; errors: string[] }> {
  const fetchImpl = args.fetchImpl ?? fetch;
  const keys = args.keys ?? new Map<string, string>();
  const tried: string[] = [];
  const errors: string[] = [];
  const hits: SearchHit[] = [];
  const run = async (name: string, job: () => Promise<SearchHit[]>) => {
    tried.push(name);
    try {
      const found = await job();
      hits.push(...found);
    } catch (error) {
      errors.push(`${name}: ${error instanceof Error ? error.message : "failed"}`);
    }
  };

  await run("duckduckgo-html", () => duckDuckGoHtml(args.query, fetchImpl, args.signal, "https://html.duckduckgo.com/html/"));
  await run("duckduckgo-lite", () => duckDuckGoHtml(args.query, fetchImpl, args.signal, "https://lite.duckduckgo.com/lite/"));
  await run("duckduckgo-instant", () => duckDuckGoInstant(args.query, fetchImpl, args.signal));
  await run("wikipedia", () => wikipediaSearch(args.query, fetchImpl, args.signal));
  await run("wikimedia", () => wikimediaSearch(args.query, fetchImpl, args.signal));
  await run("arxiv", () => arxivSearch(args.query, fetchImpl, args.signal));
  await run("crossref", () => crossrefSearch(args.query, fetchImpl, args.signal));
  for (const endpoint of SEARX) {
    await run(`searx:${new URL(endpoint).hostname}`, () => searxSearch(args.query, endpoint, fetchImpl, args.signal));
  }
  if (keys.get("brave") || process.env.BRAVE_API_KEY) {
    await run("brave", () => braveSearch(args.query, keys.get("brave") || process.env.BRAVE_API_KEY || "", fetchImpl, args.signal));
  }
  if (keys.get("tavily") || process.env.TAVILY_API_KEY) {
    await run("tavily", () => tavilySearch(args.query, keys.get("tavily") || process.env.TAVILY_API_KEY || "", fetchImpl, args.signal));
  }
  if (keys.get("serper") || process.env.SERPER_API_KEY) {
    await run("serper", () => serperSearch(args.query, keys.get("serper") || process.env.SERPER_API_KEY || "", fetchImpl, args.signal));
  }
  if (keys.get("perplexity")) {
    await run("perplexity", () => perplexitySearch(args.query, keys.get("perplexity")!, fetchImpl, args.signal));
  }

  return { hits: rankHits(hits, args.query), tried, errors };
}

async function getText(url: string, fetchImpl: FetchLike, signal?: AbortSignal, init?: RequestInit) {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/json,application/xml,application/atom+xml,text/plain" },
    signal: signal ?? AbortSignal.timeout(12000),
    redirect: "follow",
    ...init,
  });
  if (!response.ok) throw new Error(`${response.status}`);
  return response.text();
}

function parseDuckLinks(html: string, engine: string): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const match of html.matchAll(/uddg=([^&"]+)/g)) {
    try {
      const url = decodeURIComponent(match[1]);
      if (url.startsWith("http")) hits.push({ title: url, url, snippet: "", engine });
    } catch {
      /* skip */
    }
  }
  for (const match of html.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = decodeEntities(match[1]);
    if (/duckduckgo\.com|javascript:/.test(url)) continue;
    const title = decodeEntities(match[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    hits.push({ title: title || url, url, snippet: "", engine });
  }
  return hits;
}

async function duckDuckGoHtml(query: string, fetchImpl: FetchLike, signal: AbortSignal | undefined, base: string) {
  const html = await getText(`${base}?q=${encodeURIComponent(query)}`, fetchImpl, signal);
  return parseDuckLinks(html, base.includes("lite") ? "duckduckgo-lite" : "duckduckgo-html");
}

async function duckDuckGoInstant(query: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const text = await getText(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&no_redirect=1`, fetchImpl, signal);
  const json = JSON.parse(text) as { AbstractURL?: string; AbstractText?: string; Heading?: string; RelatedTopics?: { FirstURL?: string; Text?: string }[] };
  const hits: SearchHit[] = [];
  if (json.AbstractURL) hits.push({ title: json.Heading || json.AbstractURL, url: json.AbstractURL, snippet: json.AbstractText || "", engine: "duckduckgo-instant" });
  for (const topic of json.RelatedTopics ?? []) {
    if (topic.FirstURL) hits.push({ title: topic.Text?.slice(0, 80) || topic.FirstURL, url: topic.FirstURL, snippet: topic.Text || "", engine: "duckduckgo-instant" });
  }
  return hits;
}

async function wikipediaSearch(query: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const text = await getText(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json&srlimit=8`, fetchImpl, signal);
  const json = JSON.parse(text) as { query?: { search?: { title: string; snippet: string }[] } };
  return (json.query?.search ?? []).map((row) => ({
    title: row.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(row.title.replace(/ /g, "_"))}`,
    snippet: decodeEntities(row.snippet.replace(/<[^>]+>/g, " ")),
    engine: "wikipedia",
  }));
}

async function wikimediaSearch(query: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const text = await getText(`https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=8`, fetchImpl, signal);
  const json = JSON.parse(text) as { pages?: { title: string; excerpt?: string; key?: string }[] };
  return (json.pages ?? []).map((row) => ({
    title: row.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent((row.key || row.title).replace(/ /g, "_"))}`,
    snippet: decodeEntities((row.excerpt || "").replace(/<[^>]+>/g, " ")),
    engine: "wikimedia",
  }));
}

async function arxivSearch(query: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const xml = await getText(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=5`, fetchImpl, signal);
  const hits: SearchHit[] = [];
  for (const block of xml.split("<entry>").slice(1)) {
    const id = block.match(/<id>([^<]+)<\/id>/)?.[1] || "";
    const title = decodeEntities((block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "").replace(/\s+/g, " ").trim());
    const summary = decodeEntities((block.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || "").replace(/\s+/g, " ").trim());
    if (id) hits.push({ title: title || id, url: id.replace("http://", "https://"), snippet: summary.slice(0, 280), engine: "arxiv" });
  }
  return hits;
}

async function crossrefSearch(query: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const text = await getText(`https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=5`, fetchImpl, signal);
  const json = JSON.parse(text) as { message?: { items?: { URL?: string; title?: string[]; abstract?: string }[] } };
  return (json.message?.items ?? [])
    .filter((item) => item.URL)
    .map((item) => ({
      title: item.title?.[0] || item.URL!,
      url: item.URL!,
      snippet: decodeEntities((item.abstract || "").replace(/<[^>]+>/g, " ")).slice(0, 280),
      engine: "crossref",
    }));
}

async function searxSearch(query: string, endpoint: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const text = await getText(`${endpoint}?q=${encodeURIComponent(query)}&format=json`, fetchImpl, signal);
  const json = JSON.parse(text) as { results?: { title?: string; url?: string; content?: string }[] };
  return (json.results ?? [])
    .filter((row) => row.url)
    .map((row) => ({ title: row.title || row.url!, url: row.url!, snippet: row.content || "", engine: "searxng" }));
}

async function braveSearch(query: string, key: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const text = await getText(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}`, fetchImpl, signal, {
    headers: { "User-Agent": UA, Accept: "application/json", "X-Subscription-Token": key },
  });
  const json = JSON.parse(text) as { web?: { results?: { title?: string; url?: string; description?: string }[] } };
  return (json.web?.results ?? []).map((row) => ({ title: row.title || row.url!, url: row.url!, snippet: row.description || "", engine: "brave" }));
}

async function tavilySearch(query: string, key: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const response = await fetchImpl("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ api_key: key, query, max_results: 8 }),
    signal: signal ?? AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`${response.status}`);
  const json = (await response.json()) as { results?: { title?: string; url?: string; content?: string }[] };
  return (json.results ?? []).map((row) => ({ title: row.title || row.url!, url: row.url!, snippet: row.content || "", engine: "tavily" }));
}

async function serperSearch(query: string, key: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const response = await fetchImpl("https://google.serper.dev/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": key, "User-Agent": UA },
    body: JSON.stringify({ q: query }),
    signal: signal ?? AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`${response.status}`);
  const json = (await response.json()) as { organic?: { title?: string; link?: string; snippet?: string }[] };
  return (json.organic ?? []).map((row) => ({ title: row.title || row.link!, url: row.link!, snippet: row.snippet || "", engine: "serper" }));
}

async function perplexitySearch(query: string, key: string, fetchImpl: FetchLike, signal?: AbortSignal) {
  const response = await fetchImpl("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: "sonar", messages: [{ role: "user", content: query }] }),
    signal: signal ?? AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`${response.status}`);
  const json = (await response.json()) as { citations?: string[]; choices?: { message?: { content?: string } }[] };
  const snippet = json.choices?.[0]?.message?.content || "";
  return (json.citations ?? []).map((url) => ({ title: url, url, snippet, engine: "perplexity" }));
}
