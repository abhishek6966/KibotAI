import { describe, expect, it } from "vitest";
import { generateSite, inferAnswers, questionsFor } from "@/lib/sites/generate";
import { applySitePatch, diffFiles, validateSite } from "@/lib/sites/validate";

describe("website builder", () => {
  it("asks discovery questions and infers a brief", () => {
    const questions = questionsFor("A linen shop called Harbor Goods");
    expect(questions.map((item) => item.id)).toEqual(expect.arrayContaining(["audience", "kind", "industry", "brand"]));
    expect(inferAnswers("A linen shop").kind).toMatch(/Dynamic|Static/);
  });

  it("writes architecture files without lorem and validates links", () => {
    const site = generateSite({
      brief: "A linen shop called Harbor Goods that sells washed flax bedding.",
      answers: { audience: "Customers", goal: "Explain the offer", tone: "Quiet and editorial", pages: "Home, About, Contact" },
    });
    expect(site.files["brief.md"]).toContain("Harbor Goods");
    expect(site.files["architecture.md"]).toContain("mermaid");
    expect(site.files["index.html"]).not.toMatch(/lorem ipsum/i);
    expect(validateSite(site.files).ok).toBe(true);
  });

  it("patches a headline and diffs the change", () => {
    const site = generateSite({
      brief: "A linen shop called Harbor Goods that sells washed flax bedding.",
      answers: { audience: "Customers", goal: "Explain the offer", tone: "Quiet and editorial", pages: "Home only" },
    });
    const patched = applySitePatch(site.files, 'Change the headline to "Flax first"');
    expect(patched["index.html"]).toContain("Flax first");
    expect(diffFiles(site.files, patched).some((item) => item.path === "index.html")).toBe(true);
  });
});
