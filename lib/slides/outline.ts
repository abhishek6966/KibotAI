export type ChartKind = "bar" | "line" | "pie" | "area" | "scatter";
export type ShapeKind = "rect" | "ellipse" | "triangle" | "arrow" | "callout" | "line";

export type CanvasElement = {
  id: string;
  kind: "text" | "shape" | "chart" | "table" | "image" | "icon";
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  text: string;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  align: "left" | "center" | "right";
  color: string;
  fill: string;
  highlight: string;
  shape: ShapeKind;
  chart: ChartKind;
  values: number[];
  rows: string[][];
  bullet: boolean;
  level: number;
  image: string;
  link: string;
  animation: string;
};

export type SlideOutline = {
  id: string;
  title: string;
  bullets: string[];
  notes: string;
  hidden?: boolean;
  section?: string;
  transition?: string;
  comments?: string[];
  background?: string;
  elements?: CanvasElement[];
  layout?: string;
  kicker?: string;
  icon?: string;
  icons?: string[];
  chart?: { labels: string[]; values: number[]; series: string; placeholder?: boolean; source?: string };
  kpis?: { label: string; value: string; note: string }[];
  image?: { url: string; alt: string; credit: string; prompt?: string };
  table?: { headers: string[]; rows: string[][] };
  steps?: { label: string; text: string }[];
  quote?: string;
  attribution?: string;
  cards?: { title: string; text: string; icon?: string }[];
  comparison?: { left: string; right: string; leftPoints: string[]; rightPoints: string[] };
  frames?: Record<string, { x: number; y: number; w: number; h: number }>;
};

const elementDefaults = {
  rotation: 0,
  fontFamily: "Inter",
  highlight: "",
  shape: "rect" as ShapeKind,
  chart: "bar" as ChartKind,
  bullet: false,
  level: 0,
  image: "",
  link: "",
  animation: "",
};

export function normalizeElement(input: Partial<CanvasElement> & Pick<CanvasElement, "id" | "kind">): CanvasElement {
  return {
    x: 10, y: 10, w: 30, h: 12, text: "", fontSize: 18, bold: false, italic: false, underline: false, strike: false,
    align: "left", color: "1C1917", fill: "transparent", values: [], rows: [],
    ...elementDefaults,
    ...input,
  };
}

export function elementsFromOutline(slide: SlideOutline): CanvasElement[] {
  if (slide.elements?.length) return slide.elements.map((element) => normalizeElement(element));
  return [
    normalizeElement({ id: `${slide.id}_title`, kind: "text", x: 6, y: 8, w: 88, h: 16, text: slide.title, fontSize: 32, bold: true }),
    ...slide.bullets.map((bullet, index) => ({
      ...normalizeElement({ id: `${slide.id}_b${index}`, kind: "text", x: 8, y: 28 + index * 12, w: 80, h: 10, text: bullet, fontSize: 18, bullet: true }),
    })),
  ];
}

export function subjectFromPrompt(prompt: string) {
  const quoted = prompt.match(/[“"]([^”"]{2,60})[”"]/);
  if (quoted) return quoted[1].trim();
  const called = prompt.match(/\b(?:called|named|for)\s+([A-Z][\w'&-]{1,40}(?:\s+[A-Z][\w'&-]{1,40}){0,3})/);
  if (called) return called[1].trim();
  const names = [...prompt.matchAll(/\b([A-Z][\w'&-]+(?:\s+[A-Z][\w'&-]+){1,3})\b/g)].map((match) => match[1].replace(/^(?:Pitch|Build|Make|Write|Create|Design)\s+/, ""));
  const best = names.sort((a, b) => b.length - a.length)[0];
  if (best) return best;
  const clean = prompt.replace(/\s+/g, " ").trim();
  const sentence = clean.split(/[.?!]/)[0] ?? clean;
  return sentence.length > 72 ? `${sentence.slice(0, 69).trim()}…` : sentence || "Untitled";
}

function beats(subject: string, tone: string) {
  const voice = tone === "Warm" ? "Use the names of people, not categories." : tone === "Direct" ? "One sentence per line." : tone === "Playful" ? "Stay light after the fact, not instead of it." : "Stay calm and concrete.";
  return [
    { title: subject, bullets: [`${subject} is asking this room for one decision.`, "The rest of the deck is the evidence.", voice] },
    { title: `What blocks ${subject}`, bullets: ["Name the friction in one sentence.", "Say who feels it this week.", "Leave the adjectives out."] },
    { title: "Why now", bullets: ["Give the date the problem got expensive.", "Name the cost of waiting one quarter.", voice] },
    { title: "The offer", bullets: [`${subject} does one job.`, "Say what it refuses to do.", "Show the object, not a slogan."] },
    { title: "How it works", bullets: ["Three steps, in order.", "Each step has an owner.", voice] },
    { title: "Proof", bullets: ["One number from a real customer.", "The date it was measured.", "What was excluded from the count."] },
    { title: "The cost of waiting", bullets: ["What breaks if nothing changes.", "Who pays that cost.", voice] },
    { title: "The plan", bullets: ["Ninety days, three milestones.", "The first milestone is already staffed.", "Name the dependency."] },
    { title: "The ask", bullets: ["The decision, in one line.", "The amount or the time required.", "What a no looks like."] },
    { title: `Next step for ${subject}`, bullets: ["Name the owner.", "Give the room a date.", "Stop when the next action is obvious."] },
  ];
}

export function buildOutline(prompt: string, count: number, tone: string): SlideOutline[] {
  const subject = subjectFromPrompt(prompt);
  const total = Math.min(12, Math.max(3, count));
  const story = beats(subject, tone);
  return Array.from({ length: total }, (_, index) => {
    const beat = story[index] ?? story[story.length - 1];
    return { id: `slide_${index + 1}`, title: beat.title, bullets: beat.bullets, notes: "" };
  });
}

export function speakerNote(slide: SlideOutline, prompt = "") {
  const title = slide.title || prompt.slice(0, 0);
  return `Say this slowly: ${title}. ${slide.bullets[0] ?? ""}`;
}

export function slideMarkdown(slide: SlideOutline) {
  return [`# ${slide.title}`, ...slide.bullets.map((bullet) => `- ${bullet}`)].join("\n");
}

export function parseSlideMarkdown(markdown: string, id: string, notes: string): SlideOutline {
  const lines = markdown.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const title = (lines.find((line) => line.startsWith("#")) ?? lines[0] ?? "Untitled").replace(/^#+\s*/, "");
  const bullets = lines.filter((line) => /^[-*]\s+/.test(line)).map((line) => line.replace(/^[-*]\s+/, ""));
  return { id, title, bullets: bullets.length ? bullets : ["Add a point."], notes };
}

export const SLIDE_THEMES = {
  None: { bg: "F8F5F1", ink: "1C1917", accent: "9A3412", muted: "78716C" },
  Ink: { bg: "111827", ink: "F9FAFB", accent: "F59E0B", muted: "D1D5DB" },
  Harbor: { bg: "F4F7F8", ink: "102027", accent: "0F766E", muted: "5B6B73" },
  Meadow: { bg: "F7F6F2", ink: "1F2933", accent: "3F6212", muted: "64748B" },
  Night: { bg: "0B1020", ink: "E5E7EB", accent: "93C5FD", muted: "94A3B8" },
  Linen: { bg: "F7F3EC", ink: "1C1915", accent: "8C3A2F", muted: "6B6258" },
  Clinic: { bg: "F4F7F8", ink: "102027", accent: "0F766E", muted: "5B6B73" },
  Gallery: { bg: "F4F4F2", ink: "111111", accent: "111111", muted: "525252" },
  Ledger: { bg: "F4F6F8", ink: "0B1220", accent: "0F766E", muted: "475569" },
  Court: { bg: "F7F7F5", ink: "111111", accent: "1F2937", muted: "4B5563" },
  Classroom: { bg: "F8FAFC", ink: "0F172A", accent: "1D4ED8", muted: "475569" },
  Signal: { bg: "F8FAFC", ink: "0B1220", accent: "4F46E5", muted: "475569" },
  Hearth: { bg: "1C1410", ink: "F6F1E8", accent: "E7B57A", muted: "D6D3D1" },
  Civic: { bg: "F7F6F2", ink: "1F2933", accent: "3F6212", muted: "64748B" },
  Dune: { bg: "F6F1E8", ink: "3F1D12", accent: "C2410C", muted: "7C5B4A" },
} as const;

export type SlideThemeName = keyof typeof SLIDE_THEMES;
