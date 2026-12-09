import { describe, expect, it } from "vitest";
import { applyCurves, identityCurves, sampleCurve } from "@/lib/image/curves";
import { fitAspect, resizeCrop } from "@/lib/image/crop";
import { exportFilter, fadeWindows } from "@/lib/video/mix";

describe("curves", () => {
  it("keeps an identity curve flat", () => {
    expect(sampleCurve([{ x: 0, y: 0 }, { x: 255, y: 255 }], 128)).toBe(128);
  });

  it("lifts a channel when the midpoint is raised", () => {
    const value = sampleCurve([{ x: 0, y: 0 }, { x: 128, y: 200 }, { x: 255, y: 255 }], 128);
    expect(value).toBeGreaterThan(160);
    const pixels = new Uint8ClampedArray([128, 128, 128, 255]);
    const channels = identityCurves();
    channels.rgb = [{ x: 0, y: 0 }, { x: 128, y: 200 }, { x: 255, y: 255 }];
    applyCurves(pixels, channels);
    expect(pixels[0]).toBeGreaterThan(160);
  });
});

describe("crop", () => {
  it("fits a 1:1 box inside the frame", () => {
    const crop = fitAspect({ w: 400, h: 200 }, 1);
    expect(crop.w).toBeCloseTo(crop.h, 0);
    expect(crop.x).toBeGreaterThanOrEqual(0);
    expect(crop.y).toBeGreaterThanOrEqual(0);
  });

  it("moves and resizes from the opposite edge", () => {
    const start = { x: 40, y: 40, w: 100, h: 80 };
    const moved = resizeCrop(start, "move", 20, -10, { w: 400, h: 300 }, null);
    expect(moved).toMatchObject({ x: 60, y: 30, w: 100, h: 80 });
    const east = resizeCrop(start, "e", 20, 0, { w: 400, h: 300 }, null);
    expect(east.w).toBeCloseTo(120, 0);
    expect(east.x).toBe(40);
    const square = resizeCrop(start, "e", 40, 0, { w: 400, h: 300 }, 1);
    expect(square.w).toBeCloseTo(square.h, 0);
  });
});

describe("music mix", () => {
  it("fades the music bed under the tone", () => {
    const graph = exportFilter({ caption: "Harbor", seconds: 4, font: "/usr/share/fonts/DejaVuSans.ttf", hasMusic: true, volume: 0.5, fadeIn: 0.4, fadeOut: 0.8 });
    expect(graph.filter).toContain("volume=0.500");
    expect(graph.filter).toContain("afade=t=in:st=0:d=0.4");
    expect(graph.filter).toContain("afade=t=out");
    expect(graph.mapAudio).toBe("[a]");
  });

  it("shrinks fades that would overlap", () => {
    const fades = fadeWindows(2, 3, 3);
    expect(fades.fadeIn + fades.fadeOut).toBeLessThanOrEqual(2);
  });
});
