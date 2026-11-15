import { completeChat } from "@/lib/providers/chat";
import type { ClassifiedModel, FetchLike } from "@/lib/providers/types";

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
    return result.text || "No results.";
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
    if (!response.ok) throw new Error(`Google search failed (${response.status}).`);
    const json = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") || "No results.";
  }
  throw new Error("Add a Perplexity or Google key to search the web.");
}
