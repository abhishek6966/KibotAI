import { describe, expect, it } from "vitest";
import { extractReadable, canonicalUrl } from "@/lib/research/extract";
import { rankHits, searchAllEngines, subQuestions } from "@/lib/research/search";
import { extractiveReport, runResearch } from "@/lib/research/run";
import type { FetchLike } from "@/lib/providers/types";

describe("research helpers", () => {
  it("extracts readable text and ranks hits", () => {
    const page = extractReadable("<html><head><title>Universe</title></head><body><article><p>The observable universe is expanding.</p></article></body></html>");
    expect(page.title).toBe("Universe");
    expect(page.text).toMatch(/expanding/);
    expect(canonicalUrl("https://www.example.com/a/?utm_source=x#y")).toBe("https://example.com/a");
    const ranked = rankHits(
      [
        { title: "Pinterest", url: "https://pinterest.com/x", snippet: "", engine: "ddg" },
        { title: "Universe", url: "https://en.wikipedia.org/wiki/Universe", snippet: "cosmos", engine: "wikipedia" },
      ],
      "universe",
    );
    expect(ranked[0]?.url).toContain("wikipedia");
    expect(subQuestions("what is universe real truth")[0]).toMatch(/universe/);
  });

  it("searches mocked engines and writes a cited extract", async () => {
    const fetchImpl: FetchLike = async (url) => {
      const href = String(url);
      if (href.includes("api.php") && href.includes("list=search")) {
        return new Response(JSON.stringify({ query: { search: [{ title: "Universe", snippet: "observable cosmos" }] } }), { headers: { "content-type": "application/json" } });
      }
      if (href.includes("rest.php")) {
        return new Response(JSON.stringify({ pages: [{ title: "Cosmology", key: "Cosmology", excerpt: "science of the universe" }] }), { headers: { "content-type": "application/json" } });
      }
      if (href.includes("arxiv.org")) {
        return new Response("<feed><entry><id>https://arxiv.org/abs/1234</id><title>CMB</title><summary>Microwave background.</summary></entry></feed>");
      }
      if (href.includes("duckduckgo.com/?q=")) {
        return new Response(JSON.stringify({ AbstractURL: "https://en.wikipedia.org/wiki/Universe", AbstractText: "All of space and time.", Heading: "Universe", RelatedTopics: [] }));
      }
      if (href.includes("crossref.org")) {
        return new Response(JSON.stringify({ message: { items: [{ URL: "https://doi.org/10.1/example", title: ["A paper"], abstract: "stars" }] } }));
      }
      if (href.includes("searx")) {
        return new Response(JSON.stringify({ results: [{ title: "Observable universe", url: "https://en.wikipedia.org/wiki/Observable_universe", content: "The region of space visible from Earth." }] }), { headers: { "content-type": "application/json" } });
      }
      if (href.includes("html.duckduckgo") || href.includes("lite.duckduckgo")) {
        return new Response("<a href=\"https://en.wikipedia.org/wiki/Observable_universe\">Observable universe</a>");
      }
      if (href.includes("wikipedia.org/wiki") || href.includes("arxiv.org") || href.includes("doi.org")) {
        return new Response("<html><head><title>Source</title></head><body><article><p>Independent measurement of expansion and the cosmic microwave background. Philosophical claims about ultimate truth sit outside that model. Observational cosmology describes the universe as expanding from a hot dense state, with later structure forming under gravity. That is a scientific account, not a complete metaphysical answer.</p></article></body></html>");
      }
      return new Response("nope", { status: 404 });
    };
    const result = await runResearch({ question: "what is universe real truth", fetchImpl });
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.report).toMatch(/Confidence|Sources|Findings/i);
    expect(result.tried.length).toBeGreaterThan(3);
    const extract = extractiveReport("q", [{ url: "https://example.com", title: "E", text: "Hello world about truth." }]);
    expect(extract).toContain("[1]");
  });
});
