import { describe, expect, it } from "vitest";
import { generateSite } from "@/lib/sites/generate";
import { SLIDE_THEMES, buildOutline } from "@/lib/slides/outline";

describe("studio copy", () => {
  it("writes a linen shop without filler or a badge", () => {
    const site = generateSite({
      brief: "A linen shop called Harbor Goods that sells washed flax bedding.",
      answers: { audience: "Customers", goal: "Explain the offer", tone: "Quiet and editorial", pages: "Home, About, Contact" },
    });
    const html = site.files["index.html"];
    expect(html).toContain("Harbor Goods");
    expect(html).toContain("flax");
    expect(html).not.toMatch(/Made with|Explain the offer|One next step|The page speaks/);
  });

  it("keeps the prompt out of slide bullets and offers fifteen themes", () => {
    const prompt = "Pitch Harbor Goods, a washed-linen shop, to patient investors.";
    const slides = buildOutline(prompt, 5, "Professional");
    expect(slides[0].title).toBe("Harbor Goods");
    expect(slides.flatMap((slide) => slide.bullets).join(" ")).not.toContain("Pitch Harbor");
    expect(Object.keys(SLIDE_THEMES)).toHaveLength(15);
  });
});
