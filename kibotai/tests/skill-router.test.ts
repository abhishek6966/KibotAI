import { describe, expect, it } from "vitest";
import { LIBRARY } from "@/lib/skills/library";
import { routeSkills } from "@/lib/skills/router";

const CASES: { studio: "slides" | "video" | "research" | "reverse" | "websites" | "docs" | "sheets" | "image" | "agents" | "coding" | "chat" | "compare"; prompt: string; includes: string; excludes?: string }[] = [
  { studio: "slides", prompt: "Draft a pitch deck", includes: "slides", excludes: "video" },
  { studio: "video", prompt: "Cut a 12 second harbor shot", includes: "video", excludes: "xlsx" },
  { studio: "research", prompt: "Research washed linen suppliers and cite sources", includes: "research", excludes: "slides" },
  { studio: "reverse", prompt: "Reverse engineer this binary I own", includes: "reverse", excludes: "video" },
  { studio: "websites", prompt: "Build a homepage for the linen shop", includes: "web", excludes: "xlsx" },
  { studio: "docs", prompt: "Write a one-page memo", includes: "docx", excludes: "video" },
  { studio: "sheets", prompt: "Make a spreadsheet of orders", includes: "xlsx", excludes: "slides" },
  { studio: "image", prompt: "Paint a folded linen still life", includes: "canvas", excludes: "xlsx" },
  { studio: "agents", prompt: "Delegate the edit to another agent", includes: "suparagent" },
  { studio: "coding", prompt: "Refactor this function", includes: "karpathy" },
];

describe("skill router", () => {
  it("covers every named source with a credit and a short section", () => {
    expect(LIBRARY.length).toBeGreaterThan(25);
    for (const skill of LIBRARY) {
      expect(skill.credit.length).toBeGreaterThan(2);
      expect(skill.section.length).toBeLessThan(320);
      expect(skill.tools.length).toBeGreaterThan(0);
    }
  });

  it("selects the expected skill for each studio and never more than three", () => {
    for (const item of CASES) {
      const picked = routeSkills(item.studio, item.prompt);
      expect(picked.length).toBeGreaterThan(0);
      expect(picked.length).toBeLessThanOrEqual(3);
      expect(picked.map((skill) => skill.id)).toContain(item.includes);
      if (item.excludes) expect(picked.map((skill) => skill.id)).not.toContain(item.excludes);
    }
  });

  it("drops a disabled skill and keeps a pinned one", () => {
    const off = routeSkills("slides", "Draft a pitch deck", { disabled: ["slides", "ppt-design", "presentation"] });
    expect(off.map((skill) => skill.id)).not.toContain("slides");
    const pinned = routeSkills("chat", "Hello", { pinned: ["billion"] });
    expect(pinned.map((skill) => skill.id)).toContain("billion");
    expect(pinned.length).toBeLessThanOrEqual(3);
  });
});
