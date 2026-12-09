import { describe, expect, it } from "vitest";
import { cleanModelName, presentModels } from "@/lib/catalog/clean-models";

describe("catalog chip names", () => {
  it("strips the provider prefix and channel suffixes", () => {
    expect(cleanModelName("OpenAI: GPT-5.4 (batch)")).toBe("GPT-5.4");
    expect(cleanModelName("Google: Gemini 3.1 Flash Lite (free)")).toBe("Gemini 3.1 Flash Lite");
    expect(cleanModelName("Anthropic: Claude Opus 5")).toBe("Claude Opus 5");
    expect(cleanModelName("SpaceXAI: Grok 4.7 (batch)")).toBe("Grok 4.7");
  });

  it("dedupes channel copies and leads with flagship names that were actually listed", () => {
    const shown = presentModels([
      { id: "openai/gpt-5.4:batch", name: "OpenAI: GPT-5.4 (batch)" },
      { id: "openai/gpt-5.4", name: "OpenAI: GPT-5.4" },
      { id: "openai/gpt-5.4-mini", name: "OpenAI: GPT-5.4 Mini" },
      { id: "anthropic/claude-opus-5", name: "Anthropic: Claude Opus 5" },
      { id: "anthropic/claude-opus-5:batch", name: "Anthropic: Claude Opus 5 (batch)" },
      { id: "google/gemini-3.1-flash-lite", name: "Google: Gemini 3.1 Flash Lite" },
      { id: "google/gemini-3.1-flash-lite:batch", name: "Google: Gemini 3.1 Flash Lite (batch)" },
      { id: "someone/obscure-7b", name: "Someone: Obscure 7B" },
    ]);
    const names = shown.map((item) => item.name);
    expect(names.slice(0, 3)).toEqual(["GPT-5.4", "Claude Opus 5", "Gemini 3.1 Flash Lite"]);
    expect(names.indexOf("GPT-5.4 Mini")).toBeGreaterThan(2);
    expect(names.at(-1)).toBe("Obscure 7B");
    expect(new Set(names).size).toBe(names.length);
    expect(shown.find((item) => item.name === "GPT-5.4")?.provider).toBe("openai");
    expect(shown.find((item) => item.name === "Claude Opus 5")?.provider).toBe("anthropic");
    expect(shown.some((item) => item.name.includes("(batch)") || item.name.includes(":"))).toBe(false);
  });
});
