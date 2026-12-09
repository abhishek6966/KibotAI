export const LAYOUTS = ["title", "section", "bullets", "split", "kpi", "chart", "timeline", "table", "close", "comparison", "process", "funnel", "matrix", "quote", "team", "roadmap", "big-number", "image-led"] as const;
export type LayoutId = (typeof LAYOUTS)[number];

export type ChartStyle = "bar" | "line" | "dots" | "pie" | "donut" | "area" | "stacked" | "funnel" | "scatter" | "combo";
export type DeckChart = { labels: string[]; values: number[]; series: string; placeholder?: boolean; style?: ChartStyle; series2?: number[]; source?: string };

export type DeckDesign = {
  signature: string;
  seed: number;
  art: string;
  chart: "bar" | "line" | "dots";
  fontDisplay: string;
  fontBody: string;
  accent: string;
  bg: string;
  ink: string;
  muted: string;
  card: string;
  glow: string;
};
export type DeckImage = { url: string; alt: string; credit: string };
export type DeckKpi = { label: string; value: string; note: string };
export type DeckStep = { label: string; text: string };
export type DeckMediaItem = {
  id: string;
  kind: "image" | "video";
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type SlideTextStyle = {
  x?: number;
  y?: number;
  fontSize?: number;
  fontFamily?: "theme" | "serif" | "sans" | "mono";
  color?: string;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
};

export type EngineSlide = {
  id: string;
  layout: LayoutId;
  kicker: string;
  title: string;
  bullets: string[];
  emphasis?: number[];
  notes: string;
  icon: string;
  icons?: string[];
  chart?: DeckChart;
  kpis?: DeckKpi[];
  image?: DeckImage;
  table?: { headers: string[]; rows: string[][] };
  steps?: DeckStep[];
  media?: DeckMediaItem[];
  textStyles?: Record<string, SlideTextStyle>;
};

export type DesignedDeck = {
  title: string;
  theme: string;
  audience: string;
  goal: string;
  tone: string;
  tier: "local" | "model" | "frontier";
  sources: { title: string; note: string }[];
  design?: DeckDesign;
  motion?: "none" | "fade" | "push" | "wipe" | "split";
  slides: EngineSlide[];
};

export function isLayout(value: string): value is LayoutId {
  return (LAYOUTS as readonly string[]).includes(value);
}
