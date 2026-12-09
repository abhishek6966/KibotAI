import { themeIdFromName, type EngineThemeId } from "@/lib/slides/engine/themes";
import { isLayout, LAYOUTS, type DeckDesign, type DeckMediaItem, type DesignedDeck, type EngineSlide, type LayoutId, type SlideTextStyle } from "@/lib/slides/engine/types";

const ICON_NAMES = new Set([
  "ArrowRight", "Briefcase", "CheckCircle2", "Compass", "Globe", "Handshake", "Leaf",
  "Lightbulb", "Map", "Mountain", "Rocket", "Search", "ShieldCheck", "Sparkles",
  "Sprout", "Target", "TrendingUp", "Users",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function shortText(value: unknown, fallback: string, max: number) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return fallback;
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function closeTruncatedJson(source: string) {
  const closers: string[] = [];
  let inString = false;
  let escaped = false;
  for (const char of source) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (char === "\"") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (char === "{") closers.push("}");
    if (char === "[") closers.push("]");
    if (char === "}" || char === "]") closers.pop();
  }
  return `${source}${inString ? "\"" : ""}${closers.reverse().join("")}`;
}

export function parseRepairedDeckJson(raw: string): unknown | null {
  const unfenced = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .replace(/[“”]/g, "\"")
    .replace(/([{\[,:]\s*)‘([^’\r\n]*)’(?=\s*[:,}\]])/g, (_match, prefix: string, value: string) => `${prefix}${JSON.stringify(value)}`)
    .replace(/[‘’]/g, "'");
  const start = unfenced.indexOf("{");
  if (start < 0) return null;
  const end = unfenced.lastIndexOf("}");
  const candidate = (end >= start ? unfenced.slice(start, end + 1) : unfenced.slice(start))
    .replace(/,\s*([}\]])/g, "$1");
  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    try {
      return JSON.parse(closeTruncatedJson(candidate).replace(/,\s*([}\]])/g, "$1")) as unknown;
    } catch {
      return null;
    }
  }
}

function stringList(value: unknown, fallback: string[], maxItems: number, maxLength: number) {
  const items = Array.isArray(value) ? value : [];
  const output = items
    .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    .slice(0, maxItems)
    .map((item) => shortText(item, "", maxLength));
  return output.length ? output : fallback.slice(0, maxItems).map((item) => shortText(item, "", maxLength));
}

function distinctLayout(value: unknown, fallback: LayoutId, previous?: LayoutId): LayoutId {
  let layout = typeof value === "string" && isLayout(value) ? value : fallback;
  if (layout !== previous) return layout;
  const start = LAYOUTS.indexOf(layout);
  layout = LAYOUTS[(start + 1) % LAYOUTS.length];
  if (layout === previous) layout = LAYOUTS[(start + 2) % LAYOUTS.length];
  return layout;
}

function sanitizeTextStyles(value: unknown): Record<string, SlideTextStyle> | undefined {
  if (!isRecord(value)) return undefined;
  const styles: Record<string, SlideTextStyle> = {};
  for (const [id, rawStyle] of Object.entries(value).slice(0, 60)) {
    const supportedId = /^(?:kicker|title|bullet-[0-4]|image-credit|chart-series|chart-label-[0-7]|kpi-[0-3]-(?:label|value|note)|step-[0-5]-(?:label|text)|table-header-[0-4]|table-cell-(?:[0-9]|1[01])-[0-4])$/.test(id);
    if (!supportedId || !isRecord(rawStyle)) continue;
    const style: SlideTextStyle = {};
    for (const position of ["x", "y"] as const) {
      const offset = rawStyle[position];
      if (typeof offset === "number" && Number.isFinite(offset)) style[position] = Math.max(-900, Math.min(900, offset));
    }
    if (typeof rawStyle.fontSize === "number" && Number.isFinite(rawStyle.fontSize)) {
      style.fontSize = Math.max(12, Math.min(180, rawStyle.fontSize));
    }
    if (rawStyle.fontFamily === "theme" || rawStyle.fontFamily === "serif" || rawStyle.fontFamily === "sans" || rawStyle.fontFamily === "mono") {
      style.fontFamily = rawStyle.fontFamily;
    }
    if (typeof rawStyle.color === "string" && /^#[\da-f]{6}$/i.test(rawStyle.color)) style.color = rawStyle.color;
    if (typeof rawStyle.bold === "boolean") style.bold = rawStyle.bold;
    if (typeof rawStyle.italic === "boolean") style.italic = rawStyle.italic;
    if (rawStyle.align === "left" || rawStyle.align === "center" || rawStyle.align === "right") style.align = rawStyle.align;
    if (Object.keys(style).length) styles[id] = style;
  }
  return Object.keys(styles).length ? styles : undefined;
}

function sanitizeMedia(value: unknown, fallback?: DeckMediaItem[]): DeckMediaItem[] | undefined {
  if (!Array.isArray(value)) return fallback;
  const ids = new Set<string>();
  const media: DeckMediaItem[] = [];
  for (const rawItem of value.slice(0, 20)) {
    if (!isRecord(rawItem) || typeof rawItem.id !== "string" || !/^[\da-f-]{36}$/i.test(rawItem.id)) continue;
    if (ids.has(rawItem.id) || (rawItem.kind !== "image" && rawItem.kind !== "video")) continue;
    ids.add(rawItem.id);
    const width = typeof rawItem.width === "number" && Number.isFinite(rawItem.width) ? Math.max(80, Math.min(1920, rawItem.width)) : 560;
    const height = typeof rawItem.height === "number" && Number.isFinite(rawItem.height) ? Math.max(80, Math.min(1080, rawItem.height)) : 315;
    const x = typeof rawItem.x === "number" && Number.isFinite(rawItem.x) ? Math.max(0, Math.min(1920 - width, rawItem.x)) : 680;
    const y = typeof rawItem.y === "number" && Number.isFinite(rawItem.y) ? Math.max(0, Math.min(1080 - height, rawItem.y)) : 320;
    media.push({
      id: rawItem.id,
      kind: rawItem.kind,
      name: shortText(rawItem.name, "Media", 120),
      x,
      y,
      width,
      height,
    });
  }
  return media;
}

function sanitizeSlide(value: unknown, fallback: EngineSlide, index: number, previous?: LayoutId, sourceCount = 0): EngineSlide {
  const raw = isRecord(value) ? value : {};
  const rawBullets = Array.isArray(raw.bullets)
    ? raw.bullets.map((bullet) => typeof bullet === "string" && (!sourceCount || ![...bullet.matchAll(/\[(\d+)\]/g)].some((match) => Number(match[1]) > 0 && Number(match[1]) <= sourceCount))
      ? bullet.replace(/\b\d+(?:\.\d+)?%/g, "[placeholder]")
      : bullet)
    : raw.bullets;
  const bullets = stringList(rawBullets, fallback.bullets, 6, 120);
  while (bullets.length < 3) bullets.push(fallback.bullets[bullets.length] ?? "Confirm the next useful step.");
  const layout = distinctLayout(raw.layout, fallback.layout, previous);
  const rawIcon = typeof raw.icon === "string" && ICON_NAMES.has(raw.icon) ? raw.icon : fallback.icon;
  const rawIcons = Array.isArray(raw.icons)
    ? raw.icons.filter((item): item is string => typeof item === "string" && ICON_NAMES.has(item)).slice(0, 6)
    : fallback.icons;
  const steps = Array.isArray(raw.steps)
    ? raw.steps.filter(isRecord).slice(0, 6).map((step, stepIndex) => ({
      label: shortText(step.label, fallback.steps?.[stepIndex]?.label ?? `Step ${stepIndex + 1}`, 48),
      text: shortText(step.text, fallback.steps?.[stepIndex]?.text ?? "Assign an owner and a clear outcome.", 140),
    }))
    : fallback.steps;
  const rawKpis = Array.isArray(raw.kpis) ? raw.kpis.filter(isRecord).slice(0, 4) : [];
  const kpis = rawKpis.length
    ? rawKpis.map((kpi, kpiIndex) => ({
      label: shortText(kpi.label, fallback.kpis?.[kpiIndex]?.label ?? "Measure", 48),
      value: shortText(kpi.value, "[placeholder]", 32),
      note: shortText(kpi.note, fallback.kpis?.[kpiIndex]?.note ?? "Add a sourced value.", 100),
    }))
    : fallback.kpis;
  const rawChart = isRecord(raw.chart) ? raw.chart : null;
  const chartLabels = rawChart && Array.isArray(rawChart.labels)
    ? rawChart.labels.filter((item): item is string => typeof item === "string").slice(0, 8)
    : [];
  const chartValues = rawChart && Array.isArray(rawChart.values)
    ? rawChart.values.filter((item): item is number => typeof item === "number" && Number.isFinite(item)).slice(0, 8)
    : [];
  const chart = chartLabels.length && chartLabels.length === chartValues.length
    ? {
      labels: chartLabels.map((label) => shortText(label, "Item", 32)),
      values: chartValues,
      series: shortText(rawChart?.series, fallback.chart?.series ?? "Outcome", 48),
      placeholder: typeof rawChart?.placeholder === "boolean" ? rawChart.placeholder : sourceCount === 0,
      style: ["bar", "line", "dots", "pie", "donut", "area", "stacked", "funnel", "scatter", "combo"].includes(String(rawChart?.style))
        ? rawChart?.style as "bar" | "line" | "dots" | "pie" | "donut" | "area" | "stacked" | "funnel" | "scatter" | "combo"
        : fallback.chart?.style,
    }
    : fallback.chart;
  const rawTable = isRecord(raw.table) ? raw.table : null;
  const headers = rawTable && Array.isArray(rawTable.headers)
    ? rawTable.headers.filter((item): item is string => typeof item === "string").slice(0, 5)
    : [];
  const rows = rawTable && Array.isArray(rawTable.rows)
    ? rawTable.rows.filter(Array.isArray).slice(0, 6).map((row) => row.filter((item): item is string => typeof item === "string").slice(0, 5))
    : [];
  const table = headers.length && rows.length
    ? { headers: headers.map((header) => shortText(header, "Field", 40)), rows: rows.map((row) => headers.map((_, column) => shortText(row[column], "—", 48))) }
    : fallback.table;
  const image = isRecord(raw.image)
    && typeof raw.image.url === "string"
    && (/^https:\/\//i.test(raw.image.url) || raw.image.url.startsWith("data:image/") || raw.image.url.startsWith("/api/media/"))
    ? {
      url: raw.image.url.slice(0, 1000),
      alt: shortText(raw.image.alt, fallback.image?.alt ?? "Presentation visual", 120),
      credit: shortText(raw.image.credit, fallback.image?.credit ?? "Image source not provided", 160),
    }
    : fallback.image;
  const emphasis = Array.isArray(raw.emphasis)
    ? raw.emphasis.filter((item): item is number => Number.isInteger(item) && item >= 0 && item < bullets.length).slice(0, 5)
    : fallback.emphasis;
  return {
    id: shortText(raw.id, fallback.id || `slide_${index + 1}`, 64).replace(/[^a-zA-Z0-9_-]/g, "_"),
    layout,
    kicker: shortText(raw.kicker, fallback.kicker, 48),
    title: shortText(raw.title, fallback.title, 75),
    bullets,
    emphasis,
    notes: shortText(raw.notes, fallback.notes, 2000),
    icon: rawIcon,
    icons: rawIcons,
    chart,
    kpis,
    image,
    table,
    steps,
    media: sanitizeMedia(raw.media, fallback.media),
    textStyles: sanitizeTextStyles(raw.textStyles) ?? fallback.textStyles,
  };
}

export function reviewDesignedDeck(deck: DesignedDeck): string[] {
  const issues: string[] = [];
  if (!deck.slides.length) issues.push("Deck has no slides.");
  for (const [index, slide] of deck.slides.entries()) {
    if (slide.title.length > 75) issues.push(`Slide ${index + 1} title is too long.`);
    if (slide.bullets.length > 6 || slide.bullets.some((bullet) => bullet.length > 120)) issues.push(`Slide ${index + 1} copy is too long.`);
    if (!slide.icon) issues.push(`Slide ${index + 1} has no visual.`);
    if (index > 0 && slide.layout === deck.slides[index - 1].layout) issues.push(`Slide ${index + 1} repeats the previous layout.`);
  }
  return issues;
}

function varyDeckLayouts(slides: EngineSlide[]) {
  if (slides.length < 3) return slides;
  const varied = [...slides];
  varied[0] = { ...varied[0], layout: "title" };
  varied[varied.length - 1] = { ...varied[varied.length - 1], layout: "close" };
  for (let index = 1; index < varied.length - 1; index += 1) {
    const previous = varied[index - 1].layout;
    const layout = varied[index].layout;
    if (layout !== previous && layout !== "title" && layout !== "close") continue;
    const alternatives = LAYOUTS.filter((candidate) => candidate !== "title" && candidate !== "close" && candidate !== previous);
    const start = Math.max(0, LAYOUTS.indexOf(layout));
    varied[index] = { ...varied[index], layout: alternatives[(start + index) % alternatives.length] };
  }
  return varied.map((slide) => {
    if (slide.layout === "chart" && !slide.chart) {
      return { ...slide, chart: { labels: ["Baseline", "Target"], values: [0, 0], series: "Add sourced values", placeholder: true } };
    }
    if (slide.layout === "kpi" && !slide.kpis?.length) {
      return { ...slide, kpis: [
        { label: "Baseline", value: "[placeholder]", note: "Add a sourced starting value." },
        { label: "Target", value: "[placeholder]", note: "Set after the goal is agreed." },
        { label: "Observed", value: "[placeholder]", note: "Update with a dated source." },
      ] };
    }
    if (slide.layout === "timeline" && !slide.steps?.length) {
      return { ...slide, steps: [
        { label: "Define", text: "Confirm the outcome and decision owner." },
        { label: "Investigate", text: "Collect evidence and label unknowns." },
        { label: "Act", text: "Choose the next step from the findings." },
      ] };
    }
    if (slide.layout === "table" && !slide.table) {
      return { ...slide, table: { headers: ["Question", "Evidence", "Next step"], rows: [["What is known?", "[source]", "Validate"], ["What is unknown?", "[placeholder]", "Investigate"]] } };
    }
    return slide;
  });
}

function readDesign(value: unknown): DeckDesign | undefined {
  if (!isRecord(value) || typeof value.signature !== "string") return undefined;
  const chart = value.chart === "line" || value.chart === "dots" || value.chart === "bar" ? value.chart : "bar";
  return {
    signature: value.signature.slice(0, 400),
    seed: typeof value.seed === "number" ? value.seed : 0,
    art: typeof value.art === "string" ? value.art.slice(0, 40) : "editorial",
    chart,
    fontDisplay: typeof value.fontDisplay === "string" ? value.fontDisplay.slice(0, 120) : "Georgia, serif",
    fontBody: typeof value.fontBody === "string" ? value.fontBody.slice(0, 120) : "Inter, sans-serif",
    accent: typeof value.accent === "string" ? value.accent.slice(0, 16) : "#111111",
    bg: typeof value.bg === "string" ? value.bg.slice(0, 16) : "#ffffff",
    ink: typeof value.ink === "string" ? value.ink.slice(0, 16) : "#111111",
    muted: typeof value.muted === "string" ? value.muted.slice(0, 16) : "#666666",
    card: typeof value.card === "string" ? value.card.slice(0, 16) : "#ffffff",
    glow: typeof value.glow === "string" ? value.glow.slice(0, 16) : "#eeeeee",
  };
}

export function sanitizeDesignedDeck(value: unknown, fallback: DesignedDeck): { deck: DesignedDeck; accepted: boolean } {
  const raw = isRecord(value) ? value : null;
  const rawSlides = raw && Array.isArray(raw.slides) ? raw.slides : [];
  if (!raw || rawSlides.length < 3) return { deck: fallback, accepted: false };
  const sources = Array.isArray(raw.sources)
    ? raw.sources.filter(isRecord).slice(0, 12).map((source) => ({
      title: shortText(source.title, "Source", 100),
      note: shortText(source.note, "Source provided for review.", 240),
    }))
    : [];
  const slides: EngineSlide[] = [];
  for (let index = 0; index < Math.min(12, rawSlides.length); index += 1) {
    const fallbackSlide = fallback.slides[index] ?? fallback.slides[fallback.slides.length - 1];
    if (!fallbackSlide) return { deck: fallback, accepted: false };
    slides.push(sanitizeSlide(rawSlides[index], fallbackSlide, index, slides[index - 1]?.layout, sources.length));
  }
  const variedSlides = varyDeckLayouts(slides);
  const deck: DesignedDeck = {
    title: shortText(raw.title, fallback.title, 75),
    theme: themeIdFromName(typeof raw.theme === "string" ? raw.theme : fallback.theme) as EngineThemeId,
    audience: shortText(raw.audience, fallback.audience, 120),
    goal: shortText(raw.goal, fallback.goal, 180),
    tone: shortText(raw.tone, fallback.tone, 40),
    tier: raw.tier === "frontier" || raw.tier === "model" || raw.tier === "local" ? raw.tier : fallback.tier,
    sources,
    slides: variedSlides,
    design: readDesign(raw.design) ?? fallback.design,
    motion: raw.motion === "none" || raw.motion === "fade" || raw.motion === "push" || raw.motion === "wipe" || raw.motion === "split" ? raw.motion : fallback.motion,
  };
  const issues = reviewDesignedDeck(deck);
  return issues.length ? { deck: fallback, accepted: false } : { deck, accepted: true };
}

export function sanitizeModelDeck(raw: string, fallback: DesignedDeck) {
  const parsed = parseRepairedDeckJson(raw);
  return sanitizeDesignedDeck(parsed, fallback);
}

export function restoreDesignedDeck(value: unknown, fallback: DesignedDeck): DesignedDeck {
  const parsed = typeof value === "string" ? parseRepairedDeckJson(value) : value;
  if (Array.isArray(parsed)) {
    const legacy = parsed.filter(isRecord).map((slide, index) => {
      const base = fallback.slides[index] ?? fallback.slides[fallback.slides.length - 1];
      return {
        ...base,
        id: typeof slide.id === "string" ? slide.id : `slide_${index + 1}`,
        title: typeof slide.title === "string" ? slide.title : base.title,
        bullets: Array.isArray(slide.bullets) ? slide.bullets : base.bullets,
        notes: typeof slide.notes === "string" ? slide.notes : base.notes,
      };
    });
    const restored = sanitizeDesignedDeck({
      title: fallback.title,
      theme: fallback.theme,
      audience: fallback.audience,
      goal: fallback.goal,
      tone: fallback.tone,
      tier: "local",
      sources: [],
      slides: legacy,
    }, fallback);
    return restored.deck;
  }
  return sanitizeDesignedDeck(parsed, fallback).deck;
}

export function avoidConsecutiveLayouts(slides: EngineSlide[]): EngineSlide[] {
  return slides.map((slide, index) => {
    if (index === 0 || slide.layout !== slides[index - 1].layout) return slide;
    return { ...slide, layout: distinctLayout(slide.layout, "bullets", slides[index - 1].layout) };
  });
}
