import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { designDeckLocal, isNewDeckRequest } from "@/lib/slides/engine/local";
import { parseRepairedDeckJson, sanitizeModelDeck } from "@/lib/slides/engine/sanitize";
import { designDeck } from "@/lib/slides/engine/pipeline";
import { parseDeckAssistantResponse } from "@/lib/slides/engine/assistant";
import { designedDeckToPptx } from "@/lib/slides/pptx";
import type { DesignedDeck } from "@/lib/slides/engine/types";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/providers/chat", () => ({ completeChat: vi.fn() }));

function fallbackDeck() {
  return designDeckLocal({ prompt: "Monkeys facts", count: 9 });
}

function modelDeck(overrides: Partial<DesignedDeck> = {}) {
  return { ...fallbackDeck(), ...overrides };
}

describe("presentation JSON repair and sanitization", () => {
  it("strips markdown fences and repairs a truncated deck", () => {
    const deck = modelDeck();
    const truncated = JSON.stringify(deck).slice(0, -2);
    const repaired = sanitizeModelDeck(`\`\`\`json\n${truncated}\n\`\`\``, fallbackDeck());

    expect(repaired.accepted).toBe(true);
    expect(repaired.deck.slides).toHaveLength(9);
    expect(parseRepairedDeckJson("{\"slides\":[{\"title\":\"A\",},]}")).toBeTruthy();
    expect(parseRepairedDeckJson("{“title”: ‘Monkeys’, “slides”: []}")).toEqual({ title: "Monkeys", slides: [] });
  });

  it("replaces unknown and repeated layouts without repeating adjacent layouts", () => {
    const deck = modelDeck({
      slides: fallbackDeck().slides.slice(0, 3).map((slide, index) => ({
        ...slide,
        layout: (index === 0 ? "not-a-layout" : "title") as DesignedDeck["slides"][number]["layout"],
      })),
    });
    const result = sanitizeModelDeck(JSON.stringify(deck), fallbackDeck());

    expect(result.accepted).toBe(true);
    expect(result.deck.slides[0].layout).not.toBe(result.deck.slides[1].layout);
    expect(result.deck.slides[1].layout).not.toBe(result.deck.slides[2].layout);
  });

  it("preserves varied model layouts and gives the deck a title and close", () => {
    const deck = modelDeck({
      slides: fallbackDeck().slides.map((slide, index) => ({
        ...slide,
        layout: (["title", "chart", "split", "timeline", "table", "kpi", "bullets", "section", "close"][index]) as DesignedDeck["slides"][number]["layout"],
      })),
    });
    const result = sanitizeModelDeck(JSON.stringify(deck), fallbackDeck());

    expect(result.accepted).toBe(true);
    expect(result.deck.slides[0].layout).toBe("title");
    expect(result.deck.slides.at(-1)?.layout).toBe("close");
    expect(result.deck.slides.map((slide) => slide.layout)).toEqual(["title", "chart", "split", "timeline", "table", "kpi", "bullets", "section", "close"]);
  });

  it("truncates titles and bullets and replaces unsupported percentages", () => {
    const deck = modelDeck({
      slides: fallbackDeck().slides.slice(0, 3).map((slide, index) => ({
        ...slide,
        title: `Title ${index} ${"x".repeat(90)}`,
        bullets: [`We grew by 84% and reached ${"x".repeat(140)}`, "Second point", "Third point"],
      })),
    });
    const result = sanitizeModelDeck(JSON.stringify(deck), fallbackDeck());

    expect(result.accepted).toBe(true);
    for (const slide of result.deck.slides) {
      expect(slide.title.length).toBeLessThanOrEqual(75);
      expect(slide.bullets.every((bullet) => bullet.length <= 120)).toBe(true);
      expect(slide.bullets[0]).toContain("[placeholder]");
    }
  });

  it("keeps a percentage only when its inline citation references a supplied source", () => {
    const fallback = fallbackDeck();
    const deck = modelDeck({
      sources: [{ title: "Report", note: "Annual report" }],
      slides: fallback.slides.slice(0, 3).map((slide, index) => ({
        ...slide,
        bullets: [`Results grew ${index === 0 ? "84% [1]" : "84%"}.`, "Second point", "Third point"],
      })),
    });
    const result = sanitizeModelDeck(JSON.stringify(deck), fallback);

    expect(result.accepted).toBe(true);
    expect(result.deck.slides[0].bullets[0]).toContain("84% [1]");
    expect(result.deck.slides[1].bullets[0]).toContain("[placeholder]");
  });

  it("preserves safe text styling while clamping unsafe editor values", () => {
    const deck = modelDeck({
      slides: fallbackDeck().slides.map((slide, index) => index === 0
        ? {
          ...slide,
          textStyles: JSON.parse('{"title":{"x":1200,"y":-900,"fontSize":400,"fontFamily":"serif","color":"#123ABC","bold":false,"italic":true,"align":"center"},"kpi-0-label":{"fontSize":18},"bullet-0":{"fontFamily":"comic-sans","color":"red"},"arbitrary":{"fontSize":30}}'),
        }
        : slide),
    });
    const result = sanitizeModelDeck(JSON.stringify(deck), fallbackDeck());

    expect(result.accepted).toBe(true);
    expect(result.deck.slides[0].textStyles).toEqual({
      title: { x: 900, y: -900, fontSize: 180, fontFamily: "serif", color: "#123ABC", bold: false, italic: true, align: "center" },
      "kpi-0-label": { fontSize: 18 },
    });
  });

  it("preserves valid slide media and clamps its freeform geometry to the slide", () => {
    const mediaId = "8f0f3f17-5456-489c-8a09-3568861ac821";
    const deck = modelDeck({
      slides: fallbackDeck().slides.map((slide, index) => index === 0
        ? {
          ...slide,
          media: [
            { id: mediaId, kind: "video", name: " local.mp4 ", x: 1800, y: -20, width: 400, height: 10 },
            { id: "invalid-id", kind: "image", name: "bad.png", x: 0, y: 0, width: 300, height: 200 },
          ],
        }
        : slide),
    });
    const result = sanitizeModelDeck(JSON.stringify(deck), fallbackDeck());

    expect(result.accepted).toBe(true);
    expect(result.deck.slides[0].media).toEqual([
      { id: mediaId, kind: "video", name: "local.mp4", x: 1520, y: 0, width: 400, height: 80 },
    ]);
  });
});

describe("presentation intent and local deck generation", () => {
  it("recognizes typo-tolerant new-deck requests but not slide edits", () => {
    expect(isNewDeckRequest("bild monkey details ppt")).toBe(true);
    expect(isNewDeckRequest("build me a presentation on monkeys")).toBe(true);
    expect(isNewDeckRequest("@slide-1 rewrite")).toBe(false);
    expect(isNewDeckRequest("edit this presentation")).toBe(false);
  });

  describe("presentation AI assistant response", () => {
    it("accepts a complete edited deck and rejects invalid or resized results", () => {
      const current = fallbackDeck();
      const changed = {
        ...current,
        slides: current.slides.map((slide, index) => index === 1
          ? { ...slide, title: "A clearer, more specific takeaway" }
          : slide),
      };

      const result = parseDeckAssistantResponse(JSON.stringify({ reply: "I clarified the second slide.", deck: changed }), current);
      expect(result?.reply).toBe("I clarified the second slide.");
      expect(result?.deck.slides[1].title).toBe("A clearer, more specific takeaway");
      expect(parseDeckAssistantResponse(JSON.stringify({ reply: "Done.", deck: { ...changed, slides: changed.slides.slice(0, -1) } }), current)).toBeNull();
      expect(parseDeckAssistantResponse(JSON.stringify({ reply: "Done." }), current)).toBeNull();
    });

    it("accepts AI visual redesigns while preserving uploaded media identity", () => {
      const current = fallbackDeck();
      const mediaId = "8f0f3f17-5456-489c-8a09-3568861ac821";
      current.slides[0].media = [{ id: mediaId, kind: "image", name: "logo.png", x: 680, y: 320, width: 560, height: 315 }];
      const changed = {
        ...current,
        theme: "signal",
        slides: current.slides.map((slide, index) => index === 0
          ? {
            ...slide,
            icons: ["Compass", "Target", "Globe"],
            media: slide.media?.map((media) => ({ ...media, x: 900, y: 260, width: 480, height: 270 })),
          }
          : slide),
      };

      const result = parseDeckAssistantResponse(JSON.stringify({ reply: "I refreshed the slide's visual design.", deck: changed }), current);

      expect(result?.deck.theme).toBe("signal");
      expect(result?.deck.slides[0].icons).toEqual(["Compass", "Target", "Globe"]);
      expect(result?.deck.slides[0].media).toEqual([{ id: mediaId, kind: "image", name: "logo.png", x: 900, y: 260, width: 480, height: 270 }]);
    });
  });

  it("selects a stable, topic-specific layout order and theme", () => {
    const deck = designDeckLocal({ prompt: "Quarterly business review", count: 9 });
    const sameDeck = designDeckLocal({ prompt: "Quarterly business review", count: 9 });
    const otherDeck = designDeckLocal({ prompt: "A travel guide to Iceland", count: 9 });

    expect(deck.slides[0].layout).toBe("title");
    expect(deck.slides.at(-1)?.layout).toBe("close");
    expect(deck.slides.map((slide) => slide.layout)).not.toEqual([
      "title", "section", "bullets", "split", "kpi", "chart", "timeline", "table", "close",
    ]);
    expect(deck.slides.every((slide, index) => index === 0 || slide.layout !== deck.slides[index - 1].layout)).toBe(true);
    expect(deck.slides.map((slide) => slide.layout)).toEqual(sameDeck.slides.map((slide) => slide.layout));
    expect(deck.theme).not.toBe(otherDeck.theme);
    expect(deck.slides.map((slide) => slide.layout)).not.toEqual(otherDeck.slides.map((slide) => slide.layout));
  });

  it("exports the designed deck as a real PPTX archive", async () => {
    const deck = designDeckLocal({ prompt: "Monkeys facts", count: 9 });
    const bytes = await designedDeckToPptx({ title: deck.title, deck });

    expect(bytes.byteLength).toBeGreaterThan(1000);
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
  });

  it("preserves the title slide hierarchy and shows only its subtitle in PPTX", async () => {
    const deck = designDeckLocal({ prompt: "Harbor Goods positioning", count: 9 });
    deck.theme = "signal";
    deck.slides[0].title = "A deliberately long title to confirm the export keeps the web layout";
    deck.slides[0].bullets = ["VISIBLE_TITLE_SUBTITLE", "HIDDEN_EXTRA_BULLET_ONE", "HIDDEN_EXTRA_BULLET_TWO"];
    const bytes = await designedDeckToPptx({ title: deck.title, deck });
    const archive = await JSZip.loadAsync(bytes);
    const slideXml = await archive.file("ppt/slides/slide1.xml")?.async("text");
    const svgFiles = archive.file(/ppt\/media\/.*\.svg$/);
    const svgContents = await Promise.all(svgFiles.map((file) => file.async("text")));

    expect(slideXml).toContain("Presentation");
    expect(slideXml).toContain("VISIBLE_TITLE_SUBTITLE");
    expect(slideXml).not.toContain("HIDDEN_EXTRA_BULLET_ONE");
    expect(slideXml).not.toContain("HIDDEN_EXTRA_BULLET_TWO");
    expect(slideXml).toMatch(/<a:rPr[^>]*sz="5600"/);
    expect(svgContents.some((svg) => svg.includes('patternTransform="rotate(135)"'))).toBe(true);
  });

  it("positions exported kicker text after its accent line", async () => {
    const deck = designDeckLocal({ prompt: "Harbor Goods positioning", count: 3 });
    deck.slides[0].kicker = "KICKER_REGRESSION";
    const bytes = await designedDeckToPptx({ title: deck.title, deck });
    const archive = await JSZip.loadAsync(bytes);
    const slideXml = await archive.file("ppt/slides/slide1.xml")?.async("text");
    const kickerShape = slideXml?.match(/<p:sp>[\s\S]*?<\/p:sp>/g)?.find((shape) => shape.includes("KICKER_REGRESSION"));

    expect(kickerShape).toMatch(/<a:off x="1168400" y="\d+"\/>/);
  });

  it("embeds a selected local photo in the PowerPoint archive", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "kibotai-slide-media-"));
    try {
      const imagePath = join(tempDir, "local.png");
      const videoPath = join(tempDir, "local.mp4");
      await writeFile(imagePath, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
      await writeFile(videoPath, Buffer.from("test video bytes"));
      const deck = designDeckLocal({ prompt: "Monkeys facts", count: 9 });
      const mediaId = "8f0f3f17-5456-489c-8a09-3568861ac821";
      const videoId = "d373bd2b-bbe3-4f2c-879f-15e95f89a64b";
      deck.slides[0].media = [
        { id: mediaId, kind: "image", name: "local.png", x: 200, y: 160, width: 640, height: 360 },
        { id: videoId, kind: "video", name: "local.mp4", x: 900, y: 180, width: 600, height: 340 },
      ];
      const bytes = await designedDeckToPptx({
        title: deck.title,
        deck,
        mediaFiles: {
          [mediaId]: { path: imagePath, mime: "image/png" },
          [videoId]: { path: videoPath, mime: "video/mp4" },
        },
      });
      const archive = await JSZip.loadAsync(bytes);

      expect(archive.file(/ppt\/media\/.*\.png$/).length).toBeGreaterThan(0);
      expect(archive.file(/ppt\/media\/.*\.mp4$/)).toHaveLength(1);
      expect(archive.file(/ppt\/slides\/slide1\.xml$/)).toHaveLength(1);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("uses a separate storyline pass before generating slide JSON", async () => {
    const deck = fallbackDeck();
    const usage = vi.fn(async () => {});
    const generate = vi.fn(async ({ system }: { system: string; user: string }) => ({
      text: system.includes("presentation strategist")
        ? JSON.stringify({ storyline: deck.slides.map((slide) => ({ title: slide.title, takeaway: slide.bullets[0] })) })
        : JSON.stringify(deck),
      modelId: "gpt-4o",
      provider: "openai",
      tier: "frontier" as const,
      promptTokens: 10,
      completionTokens: 20,
    }));

    const result = await designDeck({ prompt: "Monkeys facts", count: 9, generate, recordUsage: usage });

    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].user).toContain("approved storyline");
    expect(usage).toHaveBeenCalledTimes(2);
    expect(result.tier).toBe("frontier");
  });
});
