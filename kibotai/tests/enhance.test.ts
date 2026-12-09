import { describe, expect, it } from "vitest";
import { enhancePrompt } from "@/lib/prompts/enhance";

describe("enhancePrompt", () => {
  it("adds audience, format, and constraint lines", () => {
    const next = enhancePrompt("Draft a launch note");
    expect(next).toContain("Draft a launch note");
    expect(next).toContain("Audience:");
    expect(next).toContain("Format:");
  });

  it("does not expand twice", () => {
    const once = enhancePrompt("Hello");
    expect(enhancePrompt(once)).toBe(once);
  });
});
