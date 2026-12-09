import { describe, expect, it } from "vitest";
import { advanceFold, EMPTY_FOLD, renderFold } from "@/lib/memory/fold";
import { localConsensus } from "@/lib/memory/text";
import { skillForPrompt, packBody } from "@/lib/skills/packs";

function turns(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: index === 4 ? "The linen order number is HG-441 and it ships Friday." : `Turn ${index} about ordinary planning.`,
  }));
}

describe("fold", () => {
  it("keeps the tail verbatim and distills only the consumed middle", () => {
    const history = turns(20);
    const state = advanceFold(history, EMPTY_FOLD);
    expect(state.foldedUntil).toBeGreaterThan(1);
    expect(state.foldedUntil).toBeLessThanOrEqual(history.length - 8);
    expect(state.blocks.some((block) => block.tier === 1 && block.active)).toBe(true);
    const view = renderFold(history, state, "What is the weather?");
    expect(view.recent.at(-1)?.content).toBe(history.at(-1)?.content);
    expect(view.digest.length).toBeGreaterThan(0);
  });

  it("restores a folded range when the question overlaps it", () => {
    const history = turns(20);
    const state = advanceFold(history, EMPTY_FOLD);
    const view = renderFold(history, state, "What was linen order HG-441?");
    expect(view.restored.some((turn) => turn.content.includes("HG-441"))).toBe(true);
  });

  it("keeps the newest request aligned after long histories are folded", () => {
    const history = turns(120);
    const state = advanceFold(history, EMPTY_FOLD);
    const view = renderFold(history, state, "What was linen order HG-441?");
    expect(view.recent.at(-1)).toEqual(history.at(-1));
    expect(view.restored.some((turn) => turn.content.includes("HG-441"))).toBe(true);
    expect(state.blocks.length).toBeLessThan(8);
    expect(view.digest.length).toBeLessThanOrEqual(6000);
  });
});

describe("skills and consensus", () => {
  it("loads the reverse pack only for reverse-engineering wording", () => {
    expect(skillForPrompt("reverse engineer this API response")).toContain("reverse");
    expect(skillForPrompt("draft a thank you note")).not.toContain("reverse");
    expect(packBody("reverse")).not.toMatch(/frida|shellcode|exploit|npx /i);
  });

  it("joins compare columns without inventing a model", () => {
    const text = localConsensus("Which cloth?", [
      { name: "openai:gpt", text: "Washed linen." },
      { name: "google:gemini", text: "Keep the flax." },
    ]);
    expect(text).toContain("Washed linen.");
    expect(text).toContain("Keep the flax.");
  });
});
