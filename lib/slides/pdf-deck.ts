import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { themeById } from "@/lib/slides/engine/themes";
import type { SlideOutline } from "@/lib/slides/outline";

function rgbOf(hex: string) {
  const raw = hex.replace("#", "");
  const n = Number.parseInt(raw, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Draw each slide on a 13.333×7.5in page using the same theme colors as the editor. */
export async function deckToPdf(input: { title: string; slides: Array<Pick<SlideOutline, "title" | "bullets" | "notes"> & { kicker?: string; layout?: string; chart?: { placeholder?: boolean } }>; theme: string; colors?: { bg: string; ink: string; accent: string; muted: string } }) {
  const named = themeById(input.theme);
  const theme = input.colors ? { ...named, ...input.colors } : named;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = 960;
  const height = 540;
  for (const slide of input.slides) {
    const page = pdf.addPage([width, height]);
    page.drawRectangle({ x: 0, y: 0, width, height, color: rgbOf(theme.bg) });
    page.drawRectangle({ x: 0, y: 0, width: 10, height, color: rgbOf(theme.accent) });
    const kicker = (slide.kicker || "").slice(0, 40);
    if (kicker) page.drawText(kicker, { x: 36, y: height - 48, size: 12, font: bold, color: rgbOf(theme.accent) });
    const title = slide.title.slice(0, 90);
    page.drawText(title, { x: 36, y: height - (slide.layout === "title" ? 250 : 92), size: slide.layout === "title" ? 32 : 24, font: bold, color: rgbOf(theme.ink), maxWidth: 620 });
    slide.bullets.slice(0, 6).forEach((bullet, index) => {
      const text = `• ${bullet}`.slice(0, 110);
      page.drawText(text, { x: 36, y: height - 150 - index * 36, size: 14, font, color: rgbOf(theme.ink), maxWidth: slide.layout === "split" ? 460 : 860 });
    });
    if (slide.chart?.placeholder) page.drawText("[placeholder] chart", { x: 640, y: 80, size: 12, font, color: rgbOf(theme.muted) });
    if (slide.notes) {
      const note = slide.notes.slice(0, 180);
      page.drawText(note, { x: 36, y: 28, size: 10, font, color: rgbOf(theme.muted), maxWidth: 880 });
    }
  }
  if (!input.slides.length) {
    const page = pdf.addPage([width, height]);
    page.drawText(input.title || "Empty deck", { x: 48, y: height / 2, size: 24, font: bold, color: rgbOf(theme.ink) });
  }
  return Buffer.from(await pdf.save());
}
