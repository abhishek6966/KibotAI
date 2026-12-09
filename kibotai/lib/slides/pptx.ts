import PptxGenJS from "pptxgenjs";
import { themeById } from "@/lib/slides/engine/themes";
import { SLIDE_THEMES, elementsFromOutline, type SlideOutline, type SlideThemeName } from "@/lib/slides/outline";
import type { DesignedDeck, SlideTextStyle } from "@/lib/slides/engine/types";

type IconNode = Array<[string, Record<string, string>]>;

const ICON_NODES: Record<string, IconNode> = {
  ArrowRight: [["path", { d: "M5 12h14" }], ["path", { d: "m12 5 7 7-7 7" }]],
  Briefcase: [["path", { d: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" }], ["rect", { width: "20", height: "14", x: "2", y: "6", rx: "2" }]],
  CheckCircle2: [["circle", { cx: "12", cy: "12", r: "10" }], ["path", { d: "m16 9-5.5 5.5L8 12" }]],
  Compass: [["circle", { cx: "12", cy: "12", r: "10" }], ["path", { d: "m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z" }]],
  Globe: [["circle", { cx: "12", cy: "12", r: "10" }], ["path", { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" }], ["path", { d: "M2 12h20" }]],
  Handshake: [["path", { d: "m11 17 2 2a1 1 0 1 0 3-3" }], ["path", { d: "m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" }], ["path", { d: "m21 3 1 11h-2" }], ["path", { d: "M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" }], ["path", { d: "M3 4h8" }]],
  Leaf: [["path", { d: "M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20" }], ["path", { d: "M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13" }]],
  Lightbulb: [["path", { d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" }], ["path", { d: "M9 18h6" }], ["path", { d: "M10 22h4" }]],
  Map: [["path", { d: "M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z" }], ["path", { d: "M15 5.764v15" }], ["path", { d: "M9 3.236v15" }]],
  Mountain: [["path", { d: "m8 3 4 8 5-5 5 15H2L8 3z" }]],
  Rocket: [["path", { d: "M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" }], ["path", { d: "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09" }], ["path", { d: "M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z" }], ["path", { d: "M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05" }]],
  Search: [["path", { d: "m21 21-4.34-4.34" }], ["circle", { cx: "11", cy: "11", r: "8" }]],
  ShieldCheck: [["path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" }], ["path", { d: "m9 12 2 2 4-4" }]],
  Sparkles: [["path", { d: "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" }], ["path", { d: "M20 2v4" }], ["path", { d: "M22 4h-4" }], ["circle", { cx: "4", cy: "20", r: "2" }]],
  Sprout: [["path", { d: "M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3" }], ["path", { d: "M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4" }], ["path", { d: "M5 21h14" }]],
  Target: [["circle", { cx: "12", cy: "12", r: "10" }], ["circle", { cx: "12", cy: "12", r: "6" }], ["circle", { cx: "12", cy: "12", r: "2" }]],
  TrendingUp: [["path", { d: "M16 7h6v6" }], ["path", { d: "m22 7-8.5 8.5-5-5L2 17" }]],
  Users: [["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }], ["path", { d: "M16 3.128a4 4 0 0 1 0 7.744" }], ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87" }], ["circle", { cx: "9", cy: "7", r: "4" }]],
};

const SLIDE_WIDTH = 1920;
const SLIDE_HEIGHT = 1080;
const PIXELS_PER_INCH = 144;

function iconData(name: string, color: string, size = 256) {
  const nodes = ICON_NODES[name] ?? ICON_NODES.Sparkles;
  const children = nodes.map(([tag, props]) => {
    const attributes = Object.entries(props)
      .map(([key, value]) => `${key}="${value.replaceAll("&", "&amp;").replaceAll("\"", "&quot;")}"`)
      .join(" ");
    return `<${tag} ${attributes}/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#${color.replace("#", "")}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function addIcon(slide: PptxGenJS.Slide, name: string, x: number, y: number, w: number, h: number, color: string) {
  slide.addImage({ data: iconData(name, color), x, y, w, h });
}

function addThemeBackdrop(slide: PptxGenJS.Slide, theme: ReturnType<typeof themeById>) {
  const ink = theme.ink;
  const accent = theme.accent;
  const glow = theme.glow;
  let pattern = "";
  if (theme.texture === "paper" || theme.texture === "ruled") {
    const spacing = theme.texture === "paper" ? 42 : 54;
    pattern = `<defs><pattern id="texture" width="1920" height="${spacing}" patternUnits="userSpaceOnUse"><path d="M0 ${spacing - 1}H1920" stroke="${ink}" stroke-opacity=".05"/></pattern></defs><rect width="100%" height="100%" fill="url(#texture)"/>`;
  } else if (theme.texture === "grid") {
    pattern = `<defs><pattern id="texture" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="${ink}" stroke-opacity=".07"/></pattern></defs><rect width="100%" height="100%" fill="url(#texture)"/>`;
  } else if (theme.texture === "diagonal") {
    pattern = `<defs><pattern id="texture" width="26" height="26" patternTransform="rotate(135)" patternUnits="userSpaceOnUse"><path d="M0 0V26" stroke="${accent}" stroke-opacity=".05"/></pattern></defs><rect width="100%" height="100%" fill="url(#texture)"/>`;
  } else if (theme.texture === "waves") {
    pattern = `<path d="M0 850C480 690 960 1010 1440 850S1920 850 2160 920M0 920C480 760 960 1080 1440 920S1920 920 2160 990" fill="none" stroke="${accent}" stroke-opacity=".06"/>`;
  } else if (theme.texture === "bloom" || theme.texture === "organic" || theme.texture === "clean") {
    pattern = `<defs><radialGradient id="glow"><stop offset="0" stop-color="${glow}" stop-opacity=".28"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs><ellipse cx="1760" cy="100" rx="520" ry="410" fill="url(#glow)"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" viewBox="0 0 ${SLIDE_WIDTH} ${SLIDE_HEIGHT}"><rect width="100%" height="100%" fill="${theme.bg}"/>${pattern}</svg>`;
  slide.addImage({ data: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, x: 0, y: 0, w: 13.333, h: 7.5 });
}

function addIconGrid(slide: PptxGenJS.Slide, names: string[], theme: ReturnType<typeof themeById>, box: { x: number; y: number; w: number; h: number }) {
  slide.addShape("roundRect", {
    ...box,
    rectRadius: 0.25,
    line: { color: theme.ink.replace("#", ""), transparency: 88 },
    fill: { color: theme.card.replace("#", "") },
  });
  const padding = 0.22;
  const gap = 0.16;
  const cellW = (box.w - padding * 2 - gap) / 2;
  const cellH = (box.h - padding * 2 - gap) / 2;
  names.slice(0, 4).forEach((name, index) => {
    const x = box.x + padding + (index % 2) * (cellW + gap);
    const y = box.y + padding + Math.floor(index / 2) * (cellH + gap);
    const glow = index % 2 === 0 ? theme.accent : theme.glow;
    slide.addShape("roundRect", {
      x, y, w: cellW, h: cellH, rectRadius: 0.2,
      line: { color: glow.replace("#", ""), transparency: 100 },
      fill: { color: glow.replace("#", ""), transparency: 87 },
    });
    const iconSize = Math.min(cellW, cellH) * 0.42;
    addIcon(slide, name, x + (cellW - iconSize) / 2, y + (cellH - iconSize) / 2, iconSize, iconSize, theme.accent);
  });
}

function fontFace(theme: ReturnType<typeof themeById>, family?: SlideTextStyle["fontFamily"]) {
  if (family === "serif") return "Georgia";
  if (family === "sans") return "Inter";
  if (family === "mono") return "Consolas";
  return theme.font.split(",")[0].replaceAll("'", "").trim();
}

function textPosition(style: SlideTextStyle | undefined, x: number, y: number) {
  return { x: x + (style?.x ?? 0) / 144, y: y + (style?.y ?? 0) / 144 };
}

function textStyle(theme: ReturnType<typeof themeById>, style: SlideTextStyle | undefined, fontSizePx: number, color: string, bold = false) {
  return {
    fontFace: fontFace(theme, style?.fontFamily),
    fontSize: Math.max(1, Math.round((style?.fontSize ?? fontSizePx) * 0.5)),
    color: (style?.color ?? `#${color}`).replace("#", ""),
    bold: style?.bold ?? bold,
    italic: style?.italic ?? false,
    align: style?.align,
  };
}

function lineCount(text: string, maxWidth: number, fontSize: number) {
  const maxUnits = maxWidth / (fontSize * 0.53);
  let lines = 1;
  let used = 0;
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const units = Math.max(1, word.length);
    if (used && used + 1 + units > maxUnits) {
      lines += 1;
      used = units;
    } else {
      used += (used ? 1 : 0) + units;
    }
  }
  return lines;
}

function inches(pixels: number) {
  return pixels / PIXELS_PER_INCH;
}

function hex(value: string) {
  return value.replace("#", "");
}

export async function deckToPptx(input: { title: string; slides: SlideOutline[]; theme: string; size: string }) {
  const engine = themeById(input.theme);
  const legacy = SLIDE_THEMES[(input.theme as SlideThemeName) in SLIDE_THEMES ? (input.theme as SlideThemeName) : "None"];
  const ink = engine ? hex(engine.ink) : legacy.ink;
  const bg = engine ? hex(engine.bg) : legacy.bg;
  const accent = engine ? hex(engine.accent) : legacy.accent;
  const muted = engine ? hex(engine.muted) : legacy.muted;
  const card = engine ? hex(engine.card) : "FFFFFF";
  const pptx = new PptxGenJS();
  pptx.title = input.title;
  pptx.author = "KibotAI";
  pptx.defineLayout({ name: "KIBOTAI_WIDE", width: 13.333, height: 7.5 });
  pptx.layout = input.size === "Compact" ? "LAYOUT_4x3" : "KIBOTAI_WIDE";
  const width = input.size === "Compact" ? 10 : 13.333;
  const height = input.size === "Compact" ? 7.5 : 7.5;
  for (const slide of input.slides) {
    const page = pptx.addSlide();
    page.background = { color: slide.background || bg };
    page.addShape("rect", { x: 0, y: 0, w: 0.12, h: height, fill: { color: accent } });
    if (slide.layout) {
      page.addText(slide.kicker || "", { x: 0.5, y: 0.38, w: 6, h: 0.32, fontFace: "Calibri", fontSize: 12, bold: true, color: accent, margin: 0 });
      page.addText(slide.title, { x: 0.5, y: slide.layout === "title" ? 2.2 : 0.75, w: slide.layout === "split" ? 6.4 : 8.6, h: 1.3, fontFace: "Georgia", fontSize: slide.layout === "title" ? 36 : 28, bold: true, color: ink, margin: 0 });
      if (slide.bullets?.length && slide.layout !== "title") {
        page.addText(slide.bullets.map((bullet) => ({ text: bullet, options: { bullet: true, breakLine: true } })), { x: 0.5, y: 2.2, w: slide.layout === "split" || slide.layout === "chart" ? 6.2 : 8.4, h: 4.4, fontFace: "Calibri", fontSize: 16, color: ink, paraSpaceAfter: 8 });
      }
      if (slide.chart) {
        const chartKind = "style" in slide.chart && slide.chart.style === "pie" ? "pie" : "style" in slide.chart && slide.chart.style === "line" ? "line" : "style" in slide.chart && slide.chart.style === "area" ? "area" : "bar";
        page.addChart(chartKind, [{ name: slide.chart.series || "Series", labels: slide.chart.labels, values: slide.chart.values }], { x: 7.1, y: 2.1, w: 5.6, h: 4.4, showLegend: false, chartColors: [accent], showValue: false, showTitle: false });
        if (slide.chart.placeholder) page.addText("[placeholder]", { x: 7.1, y: 6.55, w: 5, h: 0.3, fontSize: 11, color: muted });
      } else if (slide.kpis?.length) {
        slide.kpis.slice(0, 3).forEach((kpi, index) => {
          page.addShape("roundRect", { x: 7.2, y: 1.8 + index * 1.6, w: 5.4, h: 1.45, fill: { color: card }, rectRadius: 0.1 });
          page.addText(kpi.value, { x: 7.4, y: 1.95 + index * 1.6, w: 5, h: 0.6, fontSize: 22, bold: true, color: accent, margin: 0 });
          page.addText(kpi.label, { x: 7.4, y: 2.55 + index * 1.6, w: 5, h: 0.4, fontSize: 12, color: muted, margin: 0 });
        });
      } else if (slide.image?.url && (/^https?:/i.test(slide.image.url) || slide.image.url.startsWith("data:image/"))) {
        try {
          page.addImage(slide.image.url.startsWith("data:")
            ? { data: slide.image.url, x: 7.3, y: 2.0, w: 5.3, h: 3.6 }
            : { path: slide.image.url, x: 7.3, y: 2.0, w: 5.3, h: 3.6 });
        } catch {
          page.addText(slide.image.credit || "Image", { x: 7.3, y: 2.2, w: 5, h: 0.4, color: muted, fontSize: 12 });
        }
      }
      if (slide.notes) page.addNotes(slide.notes);
      continue;
    }
    for (const element of elementsFromOutline(slide)) {
      const box = { x: (element.x / 100) * width, y: (element.y / 100) * height, w: (element.w / 100) * width, h: (element.h / 100) * height };
      if (element.kind === "shape") page.addShape(element.shape === "ellipse" ? "ellipse" : "roundRect", { ...box, fill: { color: element.fill || accent }, rectRadius: 0.08 });
      else if (element.kind === "chart") page.addChart(element.chart === "pie" ? "pie" : element.chart === "line" ? "line" : "bar", [{ name: element.text || "Series", labels: element.values.map((_, index) => String(index + 1)), values: element.values.length ? element.values : [1, 2, 3] }], { ...box, showLegend: false, chartColors: [accent], showValue: false });
      else if (element.kind === "table") page.addTable(element.rows.length ? element.rows.map((row) => row.map((cell) => ({ text: cell }))) : [[{ text: "A" }, { text: "B" }]], { ...box, fontFace: "Calibri", fontSize: 12, color: ink, border: { type: "solid", color: "E5E7EB", pt: 0.5 } });
      else page.addText(element.text, { ...box, fontFace: "Calibri", fontSize: element.fontSize, bold: element.bold, color: element.color || ink, margin: 0 });
    }
    if (slide.notes) page.addNotes(slide.notes);
  }
  const output = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.from(output as Uint8Array);
}

export async function designedDeckToPptx(input: {
  title: string;
  deck: DesignedDeck;
  mediaFiles?: Record<string, { path: string; mime: string }>;
}) {
  const named = themeById(input.deck.theme);
  const theme = (input.deck.design
    ? { ...named, font: input.deck.design.fontDisplay, body: input.deck.design.fontBody, accent: input.deck.design.accent, bg: input.deck.design.bg, ink: input.deck.design.ink, muted: input.deck.design.muted, card: input.deck.design.card, glow: input.deck.design.glow }
    : named) as typeof named;
  const pptx = new PptxGenJS();
  pptx.title = input.title;
  pptx.author = "KibotAI";
  pptx.layout = "LAYOUT_WIDE";
  pptx.theme = {
    headFontFace: theme.font.split(",")[0].replaceAll("'", "").trim(),
    bodyFontFace: theme.body.split(",")[0].replaceAll("'", "").trim(),
  };
  for (const item of input.deck.slides) {
    const slide = pptx.addSlide();
    const isClosing = item.layout === "close";
    const isDataLayout = item.layout === "chart" || item.layout === "kpi" || item.layout === "timeline" || item.layout === "table";
    const ink = (isClosing ? theme.card : theme.ink).replace("#", "");
    const muted = (isClosing ? theme.card : theme.muted).replace("#", "");
    const kickerStyle = item.textStyles?.kicker;
    const titleStyle = item.textStyles?.title;
    slide.background = { color: (isClosing ? theme.accent : theme.bg).replace("#", "") };
    if (!isClosing) addThemeBackdrop(slide, theme);

    const contentTop = inches(172);
    const contentHeight = inches(800);
    const accent = (isClosing ? theme.card : theme.accent).replace("#", "");
    const kickerLineX = inches(112);
    const kickerLineWidth = inches(56);
    const kickerGap = inches(16);
    const kickerPosition = textPosition(kickerStyle, kickerLineX + kickerLineWidth + kickerGap, inches(112));
    slide.addShape("roundRect", {
      x: kickerLineX + (kickerStyle?.x ?? 0) / PIXELS_PER_INCH,
      y: inches(122) + (kickerStyle?.y ?? 0) / PIXELS_PER_INCH,
      w: kickerLineWidth, h: inches(8), rectRadius: 0.04,
      line: { color: accent, transparency: 100 }, fill: { color: accent },
    });
    slide.addText(item.kicker, {
      ...kickerPosition, w: inches(1400), h: inches(30),
      ...textStyle(theme, kickerStyle, 22, muted, true),
      charSpacing: 2, margin: 0,
    });

    const titleFont = titleStyle?.fontSize ?? (item.layout === "title" || isClosing ? 112 : item.layout === "section" ? 104 : item.layout === "split" ? 78 : isDataLayout ? 70 : 74);
    const titleColor = ink;
    const addTitle = (x: number, y: number, w: number, h: number, align: "left" | "center" = "left") => {
      const position = textPosition(titleStyle, x, y);
      slide.addText(item.title, {
        ...position, w, h,
        ...textStyle(theme, titleStyle, titleFont, titleColor, true),
        align: titleStyle?.align ?? align,
        breakLine: false, margin: 0, valign: "middle",
      });
    };

    const contentX = inches(112);
    const bulletStyle = item.textStyles?.["bullet-0"];
    if (isDataLayout) {
      addTitle(contentX, contentTop, inches(980), inches(100));
      const position = textPosition(bulletStyle, inches(1100), contentTop);
      slide.addText(item.bullets[0] ?? "", {
        ...position, w: inches(700), h: inches(84),
        ...textStyle(theme, bulletStyle, 25, theme.muted.replace("#", "")),
        margin: 0, fit: "shrink", valign: "middle",
      });
    }
    if (item.layout === "chart" && item.chart) {
      const seriesStyle = item.textStyles?.["chart-series"];
      const panelX = inches(112);
      const panelY = contentTop + inches(128);
      const panelW = inches(1696);
      const panelH = inches(616);
      slide.addShape("roundRect", {
        x: panelX, y: panelY, w: panelW, h: panelH, rectRadius: 0.25,
        line: { color: theme.ink.replace("#", ""), transparency: 88 },
        fill: { color: theme.card.replace("#", "") },
      });
      const seriesPosition = textPosition(seriesStyle, panelX + inches(32), panelY + inches(28));
      slide.addText(item.chart.series, {
        ...seriesPosition, w: panelW - inches(64), h: inches(36),
        ...textStyle(theme, seriesStyle, 24, theme.ink.replace("#", ""), true),
        margin: 0, fit: "shrink",
      });
      slide.addChart(item.chart.style === "pie" ? "pie" : item.chart.style === "donut" ? "doughnut" : item.chart.style === "area" ? "area" : item.chart.style === "scatter" ? "scatter" : item.chart.style === "line" || item.chart.style === "combo" ? "line" : "bar", [{ name: item.chart.series, labels: item.chart.labels, values: item.chart.values }], {
        x: panelX + inches(24), y: panelY + inches(80), w: panelW - inches(48), h: panelH - inches(132), showLegend: false,
        chartColors: [theme.accent.replace("#", "")], showValue: false, catAxisLabelColor: theme.muted.replace("#", ""),
        valAxisLabelColor: theme.muted.replace("#", ""), catAxisLabelPos: "none", showTitle: false,
      });
      item.chart.labels.forEach((label, index) => {
        const style = item.textStyles?.[`chart-label-${index}`];
        const labelWidth = panelW / item.chart!.labels.length;
        const position = textPosition(style, panelX + index * labelWidth, panelY + panelH - inches(42));
        slide.addText(label, {
          ...position, w: labelWidth, h: inches(28),
          ...textStyle(theme, style, 18, theme.muted.replace("#", "")),
          align: style?.align ?? "center", margin: 0, fit: "shrink",
        });
      });
    } else if (item.layout === "kpi" && item.kpis?.length) {
      item.kpis.slice(0, 3).forEach((kpi, index) => {
        const cardW = inches(552);
        const cardH = inches(616);
        const x = inches(112) + index * inches(572);
        const y = contentTop + inches(128);
        slide.addShape("roundRect", {
          x, y, w: cardW, h: cardH, rectRadius: 0.24,
          line: { color: theme.ink.replace("#", ""), transparency: 88 },
          fill: { color: theme.card.replace("#", "") },
        });
        const labelStyle = item.textStyles?.[`kpi-${index}-label`];
        const valueStyle = item.textStyles?.[`kpi-${index}-value`];
        const noteStyle = item.textStyles?.[`kpi-${index}-note`];
        slide.addText(kpi.label, {
          ...textPosition(labelStyle, x + inches(28), y + inches(180)), w: cardW - inches(56), h: inches(36),
          ...textStyle(theme, labelStyle, 20, theme.muted.replace("#", "")), margin: 0, align: "center",
        });
        slide.addText(kpi.value, {
          ...textPosition(valueStyle, x + inches(28), y + inches(226)), w: cardW - inches(56), h: inches(72),
          ...textStyle(theme, valueStyle, 48, theme.accent.replace("#", ""), true), margin: 0, fit: "shrink", align: "center",
        });
        slide.addText(kpi.note, {
          ...textPosition(noteStyle, x + inches(28), y + inches(310)), w: cardW - inches(56), h: inches(54),
          ...textStyle(theme, noteStyle, 18, theme.muted.replace("#", "")), margin: 0, fit: "shrink", align: "center",
        });
      });
    } else if (item.layout === "table" && item.table) {
      const rows = [item.table.headers, ...item.table.rows];
      const panelX = inches(112);
      const panelY = contentTop + inches(128);
      const panelW = inches(1696);
      const panelH = inches(616);
      slide.addShape("roundRect", {
        x: panelX, y: panelY, w: panelW, h: panelH, rectRadius: 0.25,
        line: { color: theme.ink.replace("#", ""), transparency: 88 },
        fill: { color: theme.card.replace("#", "") },
      });
      const cellWidth = (panelW - inches(64)) / item.table.headers.length;
      const cellHeight = inches(72);
      const tableY = panelY + (panelH - rows.length * cellHeight) / 2;
      rows.forEach((row, rowIndex) => row.forEach((text, columnIndex) => {
        const style = rowIndex === 0
          ? item.textStyles?.[`table-header-${columnIndex}`]
          : item.textStyles?.[`table-cell-${rowIndex - 1}-${columnIndex}`];
        const x = panelX + inches(32) + columnIndex * cellWidth;
        const y = tableY + rowIndex * cellHeight;
        slide.addShape("line", {
          x, y: y + cellHeight, w: cellWidth, h: 0,
          line: { color: theme.ink.replace("#", ""), transparency: 84, width: 0.5 },
        });
        slide.addText(text, {
          ...textPosition(style, x + inches(16), y + inches(10)),
          w: cellWidth - inches(32),
          h: cellHeight - inches(20),
          ...textStyle(theme, style, 20, (rowIndex === 0 ? theme.accent : theme.muted).replace("#", ""), rowIndex === 0),
          valign: "middle",
          margin: 0,
          fit: "shrink",
        });
      }));
    } else if (item.layout === "timeline" && item.steps?.length) {
      item.steps.slice(0, 3).forEach((step, index) => {
        const x = inches(112) + index * inches(572);
        const y = contentTop + inches(128);
        const cardW = inches(552);
        const cardH = inches(616);
        slide.addShape("roundRect", {
          x, y, w: cardW, h: cardH, rectRadius: 0.24,
          line: { color: theme.ink.replace("#", ""), transparency: 88 },
          fill: { color: theme.card.replace("#", "") },
        });
        slide.addShape("ellipse", {
          x: x + inches(32), y: y + inches(168), w: inches(64), h: inches(64),
          line: { color: theme.accent.replace("#", ""), transparency: 100 },
          fill: { color: theme.accent.replace("#", ""), transparency: 88 },
        });
        slide.addText(String(index + 1).padStart(2, "0"), {
          x: x + inches(32), y: y + inches(185), w: inches(64), h: inches(30),
          align: "center", fontSize: 12, bold: true, color: theme.accent.replace("#", ""), margin: 0,
        });
        const labelStyle = item.textStyles?.[`step-${index}-label`];
        const textStyleConfig = item.textStyles?.[`step-${index}-text`];
        slide.addText(step.label, {
          ...textPosition(labelStyle, x + inches(32), y + inches(276)), w: cardW - inches(64), h: inches(48),
          ...textStyle(theme, labelStyle, 24, theme.ink.replace("#", ""), true), margin: 0, fit: "shrink",
        });
        slide.addText(step.text, {
          ...textPosition(textStyleConfig, x + inches(32), y + inches(336)), w: cardW - inches(64), h: inches(120),
          ...textStyle(theme, textStyleConfig, 20, theme.muted.replace("#", "")), margin: 0, fit: "shrink",
        });
      });
    } else if (isClosing) {
      const iconSize = inches(96);
      const titleLines = lineCount(item.title, 1320, titleFont);
      const titleHeight = inches(titleLines * titleFont * 1.04);
      const subtitleFont = item.textStyles?.["bullet-0"]?.fontSize ?? 36;
      const subtitleHeight = inches(Math.max(1, lineCount(item.bullets[0] ?? "", 1040, subtitleFont)) * subtitleFont * 1.55);
      const groupHeight = iconSize + inches(40) + titleHeight + inches(40) + subtitleHeight;
      const groupTop = inches(112) + Math.max(0, contentHeight - groupHeight) / 2;
      addIcon(slide, item.icon, inches((SLIDE_WIDTH - 96) / 2), groupTop, iconSize, iconSize, theme.card);
      const titleY = groupTop + iconSize + inches(40);
      addTitle(inches(300), titleY, inches(1320), titleHeight, "center");
      const style = item.textStyles?.["bullet-0"];
      const position = textPosition(style, inches(440), titleY + titleHeight + inches(40));
      slide.addText(item.bullets[0] ?? "", {
        ...position, w: inches(1040), h: subtitleHeight,
        ...textStyle(theme, style, 36, ink), align: style?.align ?? "center",
        valign: "middle", breakLine: false, margin: 0,
      });
    } else if (item.layout === "section") {
      const colW = inches(656);
      const iconSize = inches(224);
      addIcon(slide, item.icon, inches(112) + (colW - iconSize) / 2, contentTop + (contentHeight - iconSize) / 2, iconSize, iconSize, theme.accent);
      const textX = inches(824);
      const titleLines = lineCount(item.title, 984, titleFont);
      const titleHeight = inches(titleLines * titleFont * 1.04);
      const subtitleFont = item.textStyles?.["bullet-0"]?.fontSize ?? 34;
      const subtitleHeight = inches(Math.max(1, lineCount(item.bullets[0] ?? "", 900, subtitleFont)) * subtitleFont * 1.55);
      const groupHeight = inches(29 + 24) + titleHeight + inches(32) + subtitleHeight;
      const groupTop = inches(112) + Math.max(0, contentHeight - groupHeight) / 2;
      slide.addText("Section", {
        x: textX, y: groupTop, w: inches(984), h: inches(29),
        fontFace: fontFace(theme), fontSize: 12, color: theme.accent.replace("#", ""),
        bold: true, charSpacing: 2, margin: 0,
      });
      const titleY = groupTop + inches(53);
      addTitle(textX, titleY, inches(984), titleHeight);
      const style = item.textStyles?.["bullet-0"];
      const position = textPosition(style, textX, titleY + titleHeight + inches(32));
      slide.addText(item.bullets[0] ?? "", {
        ...position, w: inches(900), h: subtitleHeight,
        ...textStyle(theme, style, 34, theme.muted.replace("#", "")),
        valign: "middle", margin: 0,
      });
    } else if (item.layout === "title") {
      const titleW = inches(938);
      const titleX = inches(112);
      const titleLines = lineCount(item.title, 980, titleFont);
      const titleHeight = inches(titleLines * titleFont * 1.04);
      const subtitleFont = bulletStyle?.fontSize ?? 32;
      const subtitleHeight = inches(Math.max(1, lineCount(item.bullets[0] ?? "", 820, subtitleFont)) * subtitleFont * 1.6);
      const labelHeight = inches(29);
      const labelGap = inches(24);
      const subtitleGap = inches(32);
      const groupHeight = labelHeight + labelGap + titleHeight + subtitleGap + subtitleHeight;
      const groupTop = inches(112) + Math.max(0, contentHeight - groupHeight) / 2;
      slide.addText("Presentation", {
        x: titleX, y: groupTop, w: titleW, h: labelHeight,
        fontFace: fontFace(theme), fontSize: 12, color: theme.accent.replace("#", ""),
        bold: true, charSpacing: 2, margin: 0,
      });
      const titleY = groupTop + labelHeight + labelGap;
      addTitle(titleX, titleY, titleW, titleHeight);
      const position = textPosition(bulletStyle, titleX, titleY + titleHeight + subtitleGap);
      slide.addText(item.bullets[0] ?? "", {
        ...position, w: inches(820), h: subtitleHeight,
        ...textStyle(theme, bulletStyle, 32, theme.muted.replace("#", "")),
        paraSpaceAfter: 0, margin: 0, valign: "middle",
      });
      const panel = { x: inches(1114), y: inches(272), w: inches(694), h: inches(600) };
      addIconGrid(slide, item.icons?.length ? item.icons : [item.icon, "Target", "ArrowRight"], theme, panel);
    } else if (item.layout === "split") {
      addTitle(contentX, contentTop, inches(1260), inches(112));
      const cardY = contentTop + inches(152);
      const cardW = inches(828);
      const cardH = contentHeight - inches(152);
      item.bullets.slice(0, 2).forEach((bullet, index) => {
        const x = inches(112) + index * inches(868);
        slide.addShape("roundRect", {
          x, y: cardY, w: cardW, h: cardH, rectRadius: 0.26,
          line: { color: theme.ink.replace("#", ""), transparency: 88 },
          fill: { color: theme.card.replace("#", "") },
        });
        addIcon(slide, item.icons?.[index] ?? item.icon, x + inches(48), cardY + inches(100), inches(80), inches(80), theme.accent);
        const style = item.textStyles?.[`bullet-${index}`];
        const position = textPosition(style, x + inches(48), cardY + inches(208));
        slide.addText(bullet, {
          ...position, w: cardW - inches(96), h: cardH - inches(256),
          ...textStyle(theme, style, 32, theme.ink.replace("#", "")),
          margin: 0, valign: "middle", fit: "shrink",
        });
      });
    } else {
      const titleFontSize = titleFont;
      const titleH = inches(Math.max(1, lineCount(item.title, 820, titleFontSize)) * titleFontSize * 1.04);
      addTitle(contentX, contentTop + inches(12), inches(820), titleH);
      const bulletStart = contentTop + inches(12) + titleH + inches(40);
      item.bullets.slice(0, 5).forEach((bullet, index) => {
        const style = item.textStyles?.[`bullet-${index}`];
        const bulletY = bulletStart + index * inches(64);
        const bulletX = textPosition(style, contentX + inches(48), bulletY).x;
        const bulletTextY = textPosition(style, contentX + inches(48), bulletY).y;
        const iconName = item.icons?.[index] ?? "CheckCircle2";
        addIcon(slide, iconName, contentX, bulletY + inches(4), inches(32), inches(32), theme.accent);
        slide.addText(bullet, {
          x: bulletX, y: bulletTextY, w: inches(720), h: inches(54),
          ...textStyle(theme, style, 30, (item.emphasis?.includes(index) ? theme.ink : theme.muted).replace("#", ""), item.emphasis?.includes(index) ?? false),
          margin: 0, valign: "middle", fit: "shrink",
        });
      });
      const panel = { x: inches(939), y: contentTop, w: inches(869), h: contentHeight };
      if (item.layout === "bullets") {
        slide.addShape("roundRect", {
          ...panel, rectRadius: 0.25,
          line: { color: theme.ink.replace("#", ""), transparency: 88 },
          fill: { color: theme.card.replace("#", "") },
        });
        const centerX = panel.x + panel.w / 2;
        const centerY = panel.y + panel.h / 2;
        [440, 320].forEach((diameter, index) => {
          const d = inches(diameter);
          slide.addShape("ellipse", {
            x: centerX - d / 2, y: centerY - d / 2, w: d, h: d,
            line: { color: theme.accent.replace("#", ""), transparency: index ? 76 : 86, width: 1 },
            fill: { color: theme.card.replace("#", ""), transparency: 100 },
          });
        });
        addIcon(slide, item.icons?.[0] ?? item.icon, centerX - inches(192) / 2, centerY - inches(192) / 2, inches(192), inches(192), theme.accent);
      } else {
        addIconGrid(slide, item.icons?.length ? item.icons : [item.icon, "Target", "ArrowRight"], theme, panel);
      }
    }
    if (item.image?.url && !isClosing && (item.image.url.startsWith("data:image/") || /^https?:/i.test(item.image.url))) {
      const box = { x: inches(939), y: contentTop, w: inches(780), h: inches(520) };
      try {
        slide.addImage(item.image.url.startsWith("data:") ? { data: item.image.url, ...box } : { path: item.image.url, ...box });
      } catch {
        /* The credit line still names the visual. */
      }
    }
    if (item.image && !isClosing && !isDataLayout) {
      const style = item.textStyles?.["image-credit"];
      const position = textPosition(style, inches(939), inches(item.layout === "title" ? 820 : 920));
      slide.addText(item.image.credit, {
        ...position, w: inches(869), h: inches(28),
        ...textStyle(theme, style, 20, theme.muted.replace("#", "")), margin: 0, fit: "shrink",
      });
    }
    if (isDataLayout && item.bullets.length > 1) {
      item.bullets.slice(1, 3).forEach((bullet, index) => {
        const bulletIndex = index + 1;
        const style = item.textStyles?.[`bullet-${bulletIndex}`];
        const x = inches(112) + index * inches(832);
        const position = textPosition(style, x, inches(918));
        slide.addText(bullet, {
          ...position, w: inches(800), h: inches(42),
          ...textStyle(theme, style, 21, theme.muted.replace("#", "")),
          margin: 0, fit: "shrink",
        });
      });
    }
    const footerColor = (isClosing ? theme.card : theme.muted).replace("#", "");
    addIcon(slide, item.icon, inches(1712), inches(936), inches(24), inches(24), footerColor);
    slide.addText(item.layout, {
      x: inches(1748), y: inches(938), w: inches(110), h: inches(24),
      fontFace: fontFace(theme), fontSize: 9, color: footerColor, margin: 0,
    });
    for (const media of item.media ?? []) {
      const file = input.mediaFiles?.[media.id];
      if (!file) continue;
      const box = {
        x: media.x / PIXELS_PER_INCH,
        y: media.y / PIXELS_PER_INCH,
        w: media.width / PIXELS_PER_INCH,
        h: media.height / PIXELS_PER_INCH,
        objectName: media.name,
      };
      if (media.kind === "image") {
        slide.addImage({ path: file.path, ...box, altText: media.name });
      } else {
        slide.addMedia({ type: "video", path: file.path, ...box });
      }
    }
    if (item.notes) slide.addNotes(item.notes);
  }
  const output = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.from(output as Uint8Array);
}
