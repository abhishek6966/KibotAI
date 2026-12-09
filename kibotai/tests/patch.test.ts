import { describe, expect, it } from "vitest";
import { applySlidePatch, parseSlideTag, planSlideEdit } from "@/lib/slides/patch";
import type { SlideOutline } from "@/lib/slides/outline";

const slide: SlideOutline = { id: "slide_1", title: "A very long title that should be tightened for the room", bullets: ["  First point  ", "Second"], notes: "" };

describe("slide tags", () => {
  it("reads @slide-3 and an object path", () => {
    expect(parseSlideTag("please @slide-3/title")).toEqual({ index: 2, part: "title" });
  });

  it("rewrites one slide and leaves the other", () => {
    const other: SlideOutline = { id: "slide_2", title: "Keep", bullets: ["Stay"], notes: "" };
    const { patch } = planSlideEdit(slide, "@slide-1 rewrite the copy");
    const next = applySlidePatch([slide, other], patch);
    expect(next[1].title).toBe("Keep");
    expect(next[0].title.length).toBeLessThan(slide.title.length);
  });

  it("adds a chart only on the tagged slide", () => {
    const { patch } = planSlideEdit(slide, "add a chart 4 9 2");
    const next = applySlidePatch([slide], patch);
    expect(next[0].elements?.some((element) => element.kind === "chart")).toBe(true);
  });
});
