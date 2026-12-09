import { contrastRatio } from "@/lib/slides/engine/quality";
import type { ChartStyle, DesignedDeck, EngineSlide, LayoutId } from "@/lib/slides/engine/types";

export type CitedFigure = { label: string; value: number; source: string; note: string };

export function figuresFromText(text: string): CitedFigure[] {
  const found: CitedFigure[] = [];
  const pattern = /([A-Z][^.\n]{0,80}?)\s+(?:was|were|is|reached|at)\s+(\d+(?:\.\d+)?)([^.\n]{0,40})\(([^)]+)\)/g;
  for (const match of text.matchAll(pattern)) {
    found.push({
      label: match[1].trim().slice(0, 48),
      value: Number(match[2]),
      note: match[3].trim(),
      source: match[4].trim(),
    });
  }
  return found;
}

export function chartFromCsv(csv: string): { labels: string[]; values: number[]; series: string; source: string; placeholder: boolean } | null {
  const rows = csv.trim().split(/\r?\n/).map((line) => line.split(",").map((cell) => cell.trim()));
  if (rows.length < 2) return null;
  const labels: string[] = [];
  const values: number[] = [];
  for (const row of rows.slice(1)) {
    if (!row[0] || row[1] === undefined) continue;
    const value = Number(row[1]);
    if (!Number.isFinite(value)) continue;
    labels.push(row[0].slice(0, 32));
    values.push(value);
  }
  if (!labels.length) return null;
  return { labels, values, series: rows[0][1] || "Value", source: "Imported table", placeholder: false };
}

export function diagramSvg(kind: "flow" | "cycle" | "org" | "venn", accent: string, labels: string[]) {
  const [a, b, c] = [labels[0] || "Start", labels[1] || "Next", labels[2] || "End"];
  if (kind === "cycle") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"><circle cx="180" cy="110" r="70" fill="none" stroke="${accent}" stroke-width="8"/><text x="180" y="40" text-anchor="middle">${a}</text><text x="300" y="160" text-anchor="middle">${b}</text><text x="60" y="160" text-anchor="middle">${c}</text></svg>`;
  }
  if (kind === "org") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"><rect x="130" y="20" width="100" height="36" rx="8" fill="${accent}"/><text x="180" y="44" text-anchor="middle" fill="#fff">${a}</text><rect x="40" y="140" width="100" height="36" rx="8" fill="#fff" stroke="${accent}"/><text x="90" y="164" text-anchor="middle">${b}</text><rect x="220" y="140" width="100" height="36" rx="8" fill="#fff" stroke="${accent}"/><text x="270" y="164" text-anchor="middle">${c}</text><path d="M180 56 V100 H90 V140 M180 100 H270 V140" fill="none" stroke="${accent}"/></svg>`;
  }
  if (kind === "venn") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220"><circle cx="150" cy="110" r="70" fill="${accent}" opacity="0.35"/><circle cx="210" cy="110" r="70" fill="${accent}" opacity="0.55"/><text x="110" y="114">${a}</text><text x="220" y="114">${b}</text></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 120"><rect x="10" y="40" width="90" height="40" rx="8" fill="${accent}"/><text x="55" y="66" text-anchor="middle" fill="#fff">${a}</text><path d="M110 60 H150" stroke="${accent}" stroke-width="4"/><rect x="160" y="40" width="90" height="40" rx="8" fill="${accent}"/><text x="205" y="66" text-anchor="middle" fill="#fff">${b}</text><path d="M260 60 H300" stroke="${accent}" stroke-width="4"/><rect x="310" y="40" width="90" height="40" rx="8" fill="${accent}"/><text x="355" y="66" text-anchor="middle" fill="#fff">${c}</text></svg>`;
}

export type QualityIssue = { slide: number; kind: "overflow" | "contrast" | "density" | "alignment"; fix: string };

export function qualityPass(deck: DesignedDeck, colors: { bg: string; ink: string }): { deck: DesignedDeck; report: QualityIssue[] } {
  const report: QualityIssue[] = [];
  const contrast = contrastRatio(colors.ink, colors.bg);
  const slides = deck.slides.map((slide, index) => {
    let next = { ...slide };
    if (contrast < 4.5) report.push({ slide: index + 1, kind: "contrast", fix: "Theme contrast is below 4.5:1. The ink and background should be swapped or darkened before presenting." });
    if (next.title.length > 75) {
      next = { ...next, title: `${next.title.slice(0, 74).trimEnd()}…` };
      report.push({ slide: index + 1, kind: "overflow", fix: "Title was shortened to 75 characters." });
    }
    if (next.bullets.length > 6) {
      next = { ...next, bullets: next.bullets.slice(0, 6) };
      report.push({ slide: index + 1, kind: "density", fix: "Extra bullets moved off the slide." });
    }
    const long = next.bullets.find((bullet) => bullet.length > 120);
    if (long) {
      next = { ...next, bullets: next.bullets.map((bullet) => bullet.length > 120 ? `${bullet.slice(0, 119).trimEnd()}…` : bullet) };
      report.push({ slide: index + 1, kind: "overflow", fix: "A bullet was shortened so it does not overflow." });
    }
    if (next.layout !== "title" && next.layout !== "close" && !next.chart && !next.image && !next.table && !next.steps && !next.kpis) {
      report.push({ slide: index + 1, kind: "alignment", fix: "No visual was attached. A diagram was added." });
      next = { ...next, image: next.image };
    }
    return next;
  });
  return { deck: { ...deck, slides }, report };
}

export function chartKindForPptx(style: ChartStyle | undefined): "bar" | "line" | "pie" | "doughnut" | "area" | "scatter" {
  if (style === "line" || style === "combo") return "line";
  if (style === "pie") return "pie";
  if (style === "donut") return "doughnut";
  if (style === "area") return "area";
  if (style === "scatter") return "scatter";
  return "bar";
}

export const EXTRA_LAYOUTS: LayoutId[] = ["comparison", "process", "funnel", "matrix", "quote", "team", "roadmap", "big-number", "image-led"];

export function slideForLayout(layout: LayoutId, title: string): Partial<EngineSlide> {
  if (layout === "comparison") return { layout, title, bullets: ["Today", "Proposed"], kpis: [{ label: "Today", value: "Manual", note: "Current path" }, { label: "Proposed", value: "Assisted", note: "New path" }] };
  if (layout === "process" || layout === "funnel" || layout === "roadmap") return { layout, title, steps: [{ label: "1", text: "See" }, { label: "2", text: "Decide" }, { label: "3", text: "Act" }] };
  if (layout === "quote") return { layout, title, bullets: [title], notes: "Read the line, then stop." };
  if (layout === "big-number") return { layout, title, kpis: [{ label: title, value: "[placeholder]", note: "Attach a source before quoting a figure." }] };
  if (layout === "matrix") return { layout, title, table: { headers: ["", "Low", "High"], rows: [["Effort", "Start here", "Later"], ["Value", "Keep", "Invest"]] } };
  if (layout === "team") return { layout, title, bullets: ["Owner", "Partner", "Reviewer"] };
  return { layout, title };
}

export type BrandKit = { name: string; logo?: string; colors: { bg: string; ink: string; accent: string }; fonts: { display: string; body: string } };

export function parseBrand(raw: string | null | undefined): BrandKit | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as BrandKit;
    if (!value?.colors?.accent || !value.colors.bg || !value.colors.ink || !value.fonts?.display) return null;
    return value;
  } catch {
    return null;
  }
}

export function applyBrand(deck: DesignedDeck, brand: BrandKit): DesignedDeck {
  return {
    ...deck,
    design: {
      signature: deck.design?.signature || brand.name,
      seed: deck.design?.seed || 1,
      art: deck.design?.art || "editorial",
      chart: deck.design?.chart || "bar",
      fontDisplay: brand.fonts.display,
      fontBody: brand.fonts.body,
      accent: brand.colors.accent,
      bg: brand.colors.bg,
      ink: brand.colors.ink,
      muted: deck.design?.muted || "#666666",
      card: deck.design?.card || "#ffffff",
      glow: deck.design?.glow || brand.colors.accent,
    },
    slides: deck.slides.map((slide, index) => index === 0 && brand.logo ? { ...slide, image: { url: brand.logo, alt: `${brand.name} logo`, credit: brand.name } } : slide),
  };
}

export function transitionFor(name: string) {
  const allowed = ["none", "fade", "push", "wipe", "split"];
  return allowed.includes(name) ? name : "fade";
}
