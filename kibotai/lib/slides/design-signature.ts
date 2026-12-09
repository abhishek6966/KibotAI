import { ENGINE_THEMES, themeById, type EngineThemeId } from "@/lib/slides/engine/themes";
import { LAYOUTS, type LayoutId } from "@/lib/slides/engine/types";
import type { DeckDesign } from "@/lib/slides/engine/types";

const PAIRS: { display: string; body: string }[] = [
  { display: "Georgia, 'Iowan Old Style', serif", body: "Inter, ui-sans-serif, sans-serif" },
  { display: "Palatino, 'Palatino Linotype', serif", body: "'Segoe UI', sans-serif" },
  { display: "'Trebuchet MS', 'Gill Sans', sans-serif", body: "Georgia, serif" },
  { display: "Cambria, Georgia, serif", body: "Calibri, 'Segoe UI', sans-serif" },
  { display: "'Avenir Next', 'Segoe UI', sans-serif", body: "Georgia, serif" },
  { display: "'Iowan Old Style', Palatino, serif", body: "'Avenir Next', sans-serif" },
  { display: "Inter, ui-sans-serif, sans-serif", body: "Georgia, serif" },
  { display: "'Courier New', ui-monospace, monospace", body: "Inter, sans-serif" },
];

const ARTS = ["botanical", "geometric", "editorial", "technical", "ink", "mosaic"] as const;
const CHARTS = ["bar", "line", "dots"] as const;
const ACCENTS = ["#8C3A2F", "#0F766E", "#4F46E5", "#C2410C", "#1D4ED8", "#7C3AED", "#0F766E", "#B45309", "#BE123C", "#0369A1"];

const CONTENT: LayoutId[] = ["section", "bullets", "split", "kpi", "chart", "timeline", "table"];

function hash(value: string) {
  let n = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    n ^= value.charCodeAt(i);
    n = Math.imul(n, 16777619);
  }
  return n >>> 0;
}

function themeFamily(topic: string): EngineThemeId[] {
  const text = topic.toLowerCase();
  if (/monkey|wildlife|habitat|nature/.test(text)) return ["meadow", "dune", "harbor"];
  if (/investor|startup|pitch/.test(text)) return ["signal", "ink", "gallery"];
  if (/quarter|qbr|finance|ledger/.test(text)) return ["ledger", "court", "clinic"];
  if (/clinic|health|care/.test(text)) return ["clinic", "harbor", "linen"];
  const all = Object.keys(ENGINE_THEMES) as EngineThemeId[];
  const start = hash(text) % all.length;
  return [0, 1, 2].map((step) => all[(start + step * 3) % all.length]);
}

export function layoutOrder(seed: number, count: number): LayoutId[] {
  const offset = seed % CONTENT.length;
  const step = (seed % 5) + 1;
  const body: LayoutId[] = [];
  let guard = 0;
  while (body.length < Math.max(0, count - 2) && guard < 40) {
    const next = CONTENT[(offset + body.length * step) % CONTENT.length];
    if (body[body.length - 1] !== next) body.push(next);
    else body.push(CONTENT[(CONTENT.indexOf(next) + 1) % CONTENT.length]);
    guard += 1;
  }
  const slides: LayoutId[] = ["title", ...body, "close"];
  return slides.map((layout, index) => (index > 0 && layout === slides[index - 1] ? LAYOUTS[(LAYOUTS.indexOf(layout) + 1) % LAYOUTS.length] : layout));
}

export function designSignature(topic: string, salt: number, lockedTheme?: string): DeckDesign {
  const seed = (hash(`${topic}:${salt}`) + salt * 997) >>> 0;
  const family = themeFamily(topic);
  const themeId = (lockedTheme && lockedTheme in ENGINE_THEMES ? lockedTheme : family[salt % family.length]) as EngineThemeId;
  const theme = themeById(themeId);
  const pair = PAIRS[seed % PAIRS.length];
  const art = ARTS[seed % ARTS.length];
  const chart = CHARTS[(seed >>> 3) % CHARTS.length];
  const accent = ACCENTS[(seed >>> 5) % ACCENTS.length];
  const layouts = layoutOrder(seed, 8);
  const signature = [themeId, pair.display, accent, art, chart, layouts.join(".")].join("|");
  return {
    signature,
    seed,
    art,
    chart,
    fontDisplay: pair.display,
    fontBody: pair.body,
    accent: accent === theme.accent ? ACCENTS[(ACCENTS.indexOf(accent) + 1) % ACCENTS.length] : accent,
    bg: theme.bg,
    ink: theme.ink,
    muted: theme.muted,
    card: theme.card,
    glow: theme.glow,
  };
}

export function uniqueSignature(topic: string, used: string[], lockedTheme?: string) {
  for (let salt = 0; salt < 48; salt += 1) {
    const design = designSignature(topic, salt, lockedTheme);
    if (!used.includes(design.signature)) return design;
  }
  const last = designSignature(topic, used.length + 48, lockedTheme);
  last.signature = `${last.signature}|${used.length + 1}`;
  return last;
}

export function themeIdOf(design: DeckDesign, topic: string, salt = 0) {
  const id = design.signature.split("|")[0];
  if (id in ENGINE_THEMES) return id as EngineThemeId;
  return themeFamily(topic)[salt % 3];
}
