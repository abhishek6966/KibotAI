import { completeChat } from "@/lib/providers/chat";
import type { ClassifiedModel, FetchLike } from "@/lib/providers/types";
import { searchAllEngines } from "@/lib/research/search";
import { readPage } from "@/lib/research/extract";

export async function webSearch(options: {
  query: string;
  keys: Map<string, string>;
  models: ClassifiedModel[];
  fetchImpl?: FetchLike;
}) {
  const perplexity = options.keys.get("perplexity");
  if (perplexity) {
    const sonar = options.models.find((model) => model.provider === "perplexity" && model.capabilities.includes("chat"));
    const result = await completeChat({
      provider: "perplexity",
      modelId: sonar?.modelId ?? "sonar",
      key: perplexity,
      messages: [{ role: "user", content: options.query }],
      fetchImpl: options.fetchImpl,
    });
    if (result.text) return result.text;
  }
  const google = options.keys.get("google");
  const model = options.models.find((item) => item.provider === "google" && item.capabilities.includes("chat"));
  if (google && model) {
    const fetchImpl = options.fetchImpl ?? fetch;
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.modelId)}:generateContent?key=${encodeURIComponent(google)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: options.query }] }],
          tools: [{ google_search: {} }],
        }),
      },
    );
    if (response.ok) {
      const json = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") || "";
      if (text) return text;
    }
  }
  const found = await searchAllEngines({ query: options.query, keys: options.keys, fetchImpl: options.fetchImpl });
  if (!found.hits.length) {
    throw new Error(`No public pages came back after ${found.tried.join(", ") || "every engine"}. Add a Perplexity or Google key for a deeper search.`);
  }
  const pages = [];
  for (const hit of found.hits.slice(0, 4)) {
    const page = await readPage(hit.url, options.fetchImpl ?? fetch);
    if (page.text) pages.push(`[${pages.length + 1}] ${page.title} ${page.url}\n${page.text.slice(0, 500)}`);
  }
  return pages.join("\n\n") || found.hits.map((hit, index) => `[${index + 1}] ${hit.title} ${hit.url}`).join("\n");
}
