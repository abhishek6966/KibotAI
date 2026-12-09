import { describe, expect, it } from "vitest";
import { citeResearch, draftContentPlan, parseContentPlan, parseResearchedPlan, researchQueries, topicFromPrompt } from "@/lib/slides/content-plan";
import { designSignature, uniqueSignature } from "@/lib/slides/design-signature";
import { designFromApprovedPlan } from "@/lib/slides/design-from-plan";
import { artworkSvg } from "@/lib/slides/artwork";

describe("content plan before design", () => {
  it("writes 3 to 6 bullets, notes, and a visual for every slide", () => {
    const plan = draftContentPlan("A classroom deck on monkeys for middle-school students", { count: 6, tone: "Warm" });
    expect(plan.slides.length).toBe(6);
    for (const slide of plan.slides) {
      expect(slide.title.length).toBeGreaterThan(8);
      expect(slide.title.length).toBeLessThanOrEqual(75);
      expect(slide.bullets.length).toBeGreaterThanOrEqual(3);
      expect(slide.bullets.length).toBeLessThanOrEqual(6);
      expect(slide.notes.length).toBeGreaterThan(10);
      expect(["chart", "image", "diagram", "artwork"]).toContain(slide.visual.kind);
      expect(slide.bullets.join(" ")).not.toMatch(/\d+%/);
    }
    expect(parseContentPlan(plan)?.title).toBe(plan.title);
    expect(topicFromPrompt("A classroom deck on how monkeys live")).toBe("monkeys");
    const full = draftContentPlan("How bees keep a hive", {});
    expect(full.slides.length).toBe(10);
    expect(full.slides.every((slide) => slide.bullets.length >= 3 && slide.notes.length > 10)).toBe(true);
    const researched = parseResearchedPlan(`{"title":"Bees","audience":"Gardeners","goal":"Decide","tone":"Warm","topic":"bees","slides":${JSON.stringify(full.slides)}}`, full);
    expect(researched.title).toBe("Bees");
    expect(parseResearchedPlan("not json", full).title).toBe(full.title);
    expect(researchQueries("bees")).toHaveLength(3);
    const cited = citeResearch(full, ["Bees keep honey (FAO 2020).", "A hive is not one mind.", "Check the hive this week. Source: beekeeper notes."]);
    expect(cited.slides[0].notes).toMatch(/Source:/);
  });

  it("keeps approved words and gives two topics different signatures", () => {
    const monkeys = draftContentPlan("Monkeys: habitats, diets, and social behavior", { count: 5 });
    const pitch = draftContentPlan("Startup investor pitch for a washed-linen shop", { count: 5 });
    const review = draftContentPlan("Quarterly business review: outcomes, risks, and next-quarter priorities", { count: 5 });
    const first = designFromApprovedPlan(monkeys, []);
    const second = designFromApprovedPlan(pitch, [first.design!.signature]);
    const third = designFromApprovedPlan(review, [first.design!.signature, second.design!.signature]);
    expect(first.slides[0].title).toBe(monkeys.slides[0].title);
    const layouts = first.slides.map((slide) => slide.layout);
    expect(new Set(layouts).size).toBeGreaterThan(3);
    expect(layouts[0]).toBe("title");
    expect(layouts.at(-1)).toBe("close");
    expect(new Set([first.design!.signature, second.design!.signature, third.design!.signature]).size).toBe(3);
    expect(first.theme).not.toBe(second.theme);
    expect(first.slides.some((slide) => slide.image?.url.startsWith("data:image/svg+xml"))).toBe(true);
    expect(artworkSvg({ art: "geometric", accent: "#111", ink: "#111", bg: "#fff", title: "Mark" })).toContain("data:image/svg+xml");
  });

  it("rerolls a signature that was already used", () => {
    const taken = designSignature("Harbor linen", 0);
    const next = uniqueSignature("Harbor linen", [taken.signature]);
    expect(next.signature).not.toBe(taken.signature);
  });
});
