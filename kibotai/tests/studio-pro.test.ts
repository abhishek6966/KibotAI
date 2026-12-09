import { describe, expect, it } from "vitest";
import { classifyImagePrompt, enhanceImagePrompt, imageCapabilities, parseAspect, routeImageModel, scoreImagePrompt } from "@/lib/providers/image-router";
import { parseImageIntent, parseImageIntentRegex } from "@/lib/providers/image-intent";
import { applyMask, decodeRgba, encodePng, outpaint, removeNearBackground, upscaleNearest } from "@/lib/images/pixel-edit";
import { sniffImage } from "@/lib/providers/image-check";
import { addVersion, searchImages, versionChain, type ImageVersion } from "@/lib/images/library-index";
import { applyBrand, chartFromCsv, chartKindForPptx, diagramSvg, figuresFromText, qualityPass, transitionFor } from "@/lib/slides/deck-pro";
import { stampSlideMotion } from "@/lib/slides/motion";
import { editDeckLocally } from "@/lib/slides/nl-edit";
import { extractPdfText, importPptxDetailed, importWorkbook } from "@/lib/slides/import-deck";
import { importPptx, importXlsx, rowsToCsv } from "@/lib/slides/import-deck";
import { parseBrand } from "@/lib/slides/deck-pro";
import { designDeckLocal } from "@/lib/slides/engine/local";
import JSZip from "jszip";
import type { DesignedDeck } from "@/lib/slides/engine/types";

describe("image routing, edits, and the library", () => {
  it("routes by prompt type and honors an override", () => {
    expect(classifyImagePrompt("a logo for a linen shop")).toBe("logo");
    expect(classifyImagePrompt("poster with the words harbor open")).toBe("text");
    expect(classifyImagePrompt("illustration of a monkey")).toBe("illustration");
    const available = [{ provider: "ideogram" }, { provider: "bfl" }];
    expect(routeImageModel("poster with words", available).provider).toBe("ideogram");
    expect(routeImageModel("a photograph of linen", available, { provider: "bfl" }).reason).toBe("Chosen in the studio");
    expect(imageCapabilities("google").variations).toBe(1);
    expect(imageCapabilities("fal").seed).toBe(true);
    expect(parseAspect("21:9").ratio).toBe("21:9");
    expect(parseAspect("5:2").width).toBeGreaterThan(parseAspect("5:2").height);
    expect(enhanceImagePrompt("linen")).toMatch(/photograph/i);
  });

  it("uses the model intent when a key exists and the regex otherwise", async () => {
    expect(parseImageIntentRegex("remove the background").intent).toBe("remove-background");
    expect(parseImageIntentRegex("upscale this").intent).toBe("upscale");
    const parsed = await parseImageIntent("make the sky wider", async () => '{"intent":"outpaint","detail":"sky"}');
    expect(parsed.intent).toBe("outpaint");
    const fallback = await parseImageIntent("erase the cup", async () => "nope");
    expect(fallback.intent).toBe("remove-object");
  });

  it("edits pixels locally and keeps a version chain", () => {
    const base = decodeRgba(2, 2, [10, 10, 10, 255]);
    base.data[0] = 250; base.data[1] = 250; base.data[2] = 250;
    const cut = removeNearBackground({ ...base, data: base.data }, 12);
    expect(cut.data[3] === 0 || cut.data[7] === 0).toBe(true);
    expect(upscaleNearest(base, 2).width).toBe(4);
    expect(outpaint(base, 1).width).toBe(4);
    const mask = new Uint8ClampedArray(4);
    mask[0] = 255;
    expect(applyMask(base, mask, [0, 0, 0, 0]).data[3]).toBe(0);
    const png = encodePng(base);
    expect(sniffImage(png)).toBe("image/png");
    const first: ImageVersion = { id: "a", title: "Mark", preview: "/a", parentId: "", tags: ["logo"], collection: "Brand", prompt: "logo", createdAt: "1" };
    const second = addVersion(first, { id: "b", title: "Mark 2", preview: "/b", tags: ["flat"], collection: "Brand", prompt: "flat logo", createdAt: "2" });
    expect(versionChain([first, second], "b").map((item) => item.id)).toEqual(["a", "b"]);
    expect(searchImages([first, second], "flat").map((item) => item.id)).toEqual(["b"]);
    expect(scoreImagePrompt("red linen sheet", "a red linen sheet on a table").ok).toBe(true);
    expect(scoreImagePrompt("red linen sheet", "watermark and garbled text").ok).toBe(false);
  });
});

describe("presentation data, charts, and the quality pass", () => {
  it("keeps cited figures and flags a placeholder only when the table is empty", () => {
    const figures = figuresFromText("Berth use was 12 calls (Harbor log 2026).");
    expect(figures[0]).toMatchObject({ value: 12, source: "Harbor log 2026" });
    const chart = chartFromCsv("Place,Calls\nNorth,4\nSouth,6");
    expect(chart?.placeholder).toBe(false);
    expect(chart?.labels).toEqual(["North", "South"]);
    expect(chartFromCsv("only-a-header")).toBeNull();
    expect(chartKindForPptx("donut")).toBe("doughnut");
    expect(chartKindForPptx("stacked")).toBe("bar");
    expect(diagramSvg("org", "#111", ["Lead", "Research", "Review"])).toContain("<svg");
    expect(transitionFor("wipe")).toBe("wipe");
    expect(transitionFor("spin")).toBe("fade");
  });

  it("reports low contrast and shortens an overflowing title", () => {
    const deck = designDeckLocal({ prompt: "Harbor notes", count: 4 }) as DesignedDeck;
    deck.slides[1] = { ...deck.slides[1], title: "T".repeat(90), bullets: ["one", "two", "three", "four", "five", "six", "seven"] };
    const result = qualityPass(deck, { bg: "#ffffff", ink: "#f4f4f4" });
    expect(result.deck.slides[1].title.length).toBeLessThanOrEqual(75);
    expect(result.deck.slides[1].bullets.length).toBeLessThanOrEqual(6);
    expect(result.report.some((item) => item.kind === "contrast")).toBe(true);
    const branded = applyBrand(result.deck, { name: "Harbor", colors: { bg: "#111", ink: "#fff", accent: "#0F766E" }, fonts: { display: "Georgia", body: "Inter" }, logo: "data:image/svg+xml,x" });
    expect(branded.design?.accent).toBe("#0F766E");
  });

  it("reads slide text from a pptx and the first sheet of an xlsx", async () => {
    const pptx = new JSZip();
    pptx.file("ppt/slides/slide1.xml", `<p:sld><a:t>Harbor brief</a:t><a:t>One owner</a:t></p:sld>`);
    const slides = await importPptx(Buffer.from(await pptx.generateAsync({ type: "nodebuffer" })));
    expect(slides[0]).toEqual({ title: "Harbor brief", bullets: ["One owner"] });
    const xlsx = new JSZip();
    xlsx.file("xl/sharedStrings.xml", `<sst><si><t>Place</t></si><si><t>North</t></si></sst>`);
    xlsx.file("xl/worksheets/sheet1.xml", `<worksheet><sheetData><row><c t="s"><v>0</v></c><c><v>Calls</v></c></row><row><c t="s"><v>1</v></c><c><v>4</v></c></row></sheetData></worksheet>`);
    const rows = await importXlsx(Buffer.from(await xlsx.generateAsync({ type: "nodebuffer" })));
    expect(rowsToCsv(rows)).toContain("North,4");
    const book = new JSZip();
    book.file("xl/workbook.xml", `<workbook><sheet name="Calls" r:id="r1"/><sheet name="Notes" r:id="r2"/></workbook>`);
    book.file("xl/_rels/workbook.xml.rels", `<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>`);
    book.file("xl/worksheets/sheet1.xml", `<worksheet><sheetData><row><c><v>North</v></c></row></sheetData></worksheet>`);
    book.file("xl/worksheets/sheet2.xml", `<worksheet><sheetData><row><c><v>Later</v></c></row></sheetData></worksheet>`);
    const sheets = await importWorkbook(Buffer.from(await book.generateAsync({ type: "nodebuffer" })));
    expect(sheets.map((sheet) => sheet.name)).toEqual(["Calls", "Notes"]);
    expect(extractPdfText(Buffer.from("BT (Harbor brief) Tj ET"))).toEqual(["Harbor brief"]);
    const moved = await stampSlideMotion(Buffer.from(await pptx.generateAsync({ type: "nodebuffer" })), ["fade"]);
    const stamped = await JSZip.loadAsync(moved);
    const xml = await stamped.file("ppt/slides/slide1.xml")!.async("string");
    expect(xml).toContain("<p:fade/>");
    expect(xml).toContain("<p:timing>");
    const edited = editDeckLocally(designDeckLocal({ prompt: "Harbor notes", count: 4 }), "make slide 2 more visual");
    expect(edited.deck.slides[1].layout).toBe("image-led");
    expect(edited.reply).toMatch(/slide 2/);
    const withImage = new JSZip();
    withImage.file("ppt/media/pic.png", Buffer.from("png"));
    withImage.file("ppt/slides/slide1.xml", `<p:sld><a:t>Harbor</a:t></p:sld>`);
    withImage.file("ppt/slides/_rels/slide1.xml.rels", `<Relationships><Relationship Target="../media/pic.png"/></Relationships>`);
    const detailed = await importPptxDetailed(Buffer.from(await withImage.generateAsync({ type: "nodebuffer" })));
    expect(detailed.slides[0].images?.[0].name).toBe("pic.png");
    expect(detailed.images[0].bytes.length).toBeGreaterThan(0);
    expect((await importXlsx(Buffer.from(await book.generateAsync({ type: "nodebuffer" })), "Notes"))[0]).toEqual(["Later"]);
    expect(parseBrand(JSON.stringify({ name: "Harbor", colors: { bg: "#111", ink: "#fff", accent: "#0F766E" }, fonts: { display: "Georgia", body: "Inter" } }))?.name).toBe("Harbor");
    expect(parseBrand("nope")).toBeNull();
  });
});
