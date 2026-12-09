import { describe, expect, it } from "vitest";
import { refineImagePrompt, shouldRetryImage, sniffImage } from "@/lib/providers/image-check";
import { interpolateStroke, mapPointer, ringCenter, stampKind } from "@/lib/image/brush";
import { classifyEdit, shouldSendMask } from "@/lib/image/instruct";
import { phraseToCron } from "@/lib/cron-phrase";
import { nextRun } from "@/lib/cron";

describe("image pipeline and brush", () => {
  it("sniffs real image bytes and retries a bad body once", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(sniffImage(png)).toBe("image/png");
    expect(sniffImage(Buffer.from("not-an-image"))).toBeNull();
    expect(shouldRetryImage(false, 0)).toBe(true);
    expect(shouldRetryImage(false, 1)).toBe(false);
    expect(refineImagePrompt("a linen sheet", 1)).toMatch(/linen/);
  });

  it("fills a sparse drag and keeps a soft round tip off fillRect", () => {
    const points = interpolateStroke({ x: 0, y: 10 }, { x: 200, y: 10 }, 20);
    expect(points.length).toBeGreaterThan(2);
    expect(points[0]?.x).toBeGreaterThan(0);
    expect(points.at(-1)?.x).toBeCloseTo(200);
    expect(stampKind("round", 80)).toBe("radial");
    expect(stampKind("square", 100)).toBe("rect");
    const mapped = mapPointer(150, 80, { left: 50, top: 20, width: 200, height: 100 }, 400, 200);
    expect(mapped).toEqual({ x: 200, y: 120 });
    expect(ringCenter(150, 80, { left: 50, top: 20 })).toEqual({ x: 100, y: 60 });
    expect(mapPointer(10, 10, { left: 0, top: 0, width: 100, height: 100 }, 100, 100)).toEqual({ x: 10, y: 10 });
    expect(mapPointer(20, 20, { left: 0, top: 0, width: 40, height: 40 }, 80, 80).x).toBeCloseTo(40);
  });

  it("keeps warmth local and sends a mask only for a generative edit", () => {
    expect(classifyEdit("make the lighting warmer").kind).toBe("local");
    expect(classifyEdit("remove the background").kind).toBe("generative");
    expect(shouldSendMask(false, classifyEdit("remove the background"))).toBe(false);
    expect(shouldSendMask(true, classifyEdit("remove the background"))).toBe(true);
    expect(shouldSendMask(true, classifyEdit("make the lighting warmer"))).toBe(false);
  });

  it("turns every Monday 9am into the next Monday morning", () => {
    expect(phraseToCron("every Monday 9am")).toBe("0 9 * * 1");
    const from = new Date("2026-12-07T08:00:00");
    const next = nextRun("0 9 * * 1", from);
    expect(next.getDay()).toBe(1);
    expect(next.getHours()).toBe(9);
  });
});