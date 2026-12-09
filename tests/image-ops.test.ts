import { describe, expect, it } from "vitest";
import { bicubicUpscale, floodSelect, mapCanvasPoint, nextZoom, type Rgba } from "@/lib/image/ops";
import { composeEditPrompt, methodLabel } from "@/lib/images/thread";
import { pollinationsUrl } from "@/lib/providers/images";
import { sniffVideo, enhanceVideoPrompt } from "@/lib/providers/video";
import { videoAttemptOrder } from "@/lib/providers/video-chain";

function rgba(width: number, height: number, fill = [10, 20, 30, 255]): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(fill, i);
  return { width, height, data };
}

describe("image ops and follow-up edits", () => {
  it("maps pointer coordinates through zoom and floods a selection", () => {
    const point = mapCanvasPoint(25, 25, { left: 0, top: 0, width: 50, height: 50 }, 100, 100);
    expect(point).toEqual({ x: 50, y: 50 });
    const mask = floodSelect(rgba(4, 4), 1, 1, 8);
    expect(mask[0]).toBe(1);
    expect(nextZoom(1, 1)).toBeGreaterThan(1);
    expect(bicubicUpscale(rgba(2, 2), 2).width).toBe(4);
  });

  it("labels regenerate fallbacks and builds Pollinations nologo URLs", () => {
    expect(composeEditPrompt("a cat in rain", "make it night")).toMatch(/make it night/);
    expect(methodLabel("regenerate", true)).toMatch(/modified prompt/i);
    expect(pollinationsUrl("cat", 1280, 1280)).toContain("nologo=true");
    expect(pollinationsUrl("cat", 1280, 1280)).toContain("referrer=kibotai.app");
  });
});

describe("video chain", () => {
  it("prefers NVIDIA Cosmos then Veo then Hugging Face then Pollinations", () => {
    const order = videoAttemptOrder({ keys: new Map([["nvidia", "x"], ["google", "y"], ["huggingface", "z"]]) });
    expect(order[0]?.provider).toBe("nvidia");
    expect(order.some((item) => item.provider === "pollinations")).toBe(true);
    expect(enhanceVideoPrompt("rain")).toMatch(/Cinematic/);
    expect(sniffVideo(Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]))).toBe("video/mp4");
  });
});
