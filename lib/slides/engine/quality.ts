import { LAYOUTS, type DesignedDeck, type EngineSlide, type LayoutId } from "@/lib/slides/engine/types";
import { ENGINE_THEMES, themeById, type EngineThemeId } from "@/lib/slides/engine/themes";

type ExtraSlide = Omit<EngineSlide, "layout"> & {
  layout: string;
  quote?: string;
  attribution?: string;
  cards?: { title: string; text: string; icon?: string }[];
  comparison?: { left: string; right: string; leftPoints: string[]; rightPoints: string[] };
};
type ExtraDeck = Omit<DesignedDeck, "slides"> & { slides: ExtraSlide[]; review?: string[] };

export function clipText(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sliced = clean.slice(0, Math.max(1, max - 1)).trimEnd();
  return `${sliced}…`;
}

/** Replace a bare percentage. A bracketed placeholder or an explicit source may stay. */
export function scrubPercents(text: string) {
  if (/\[placeholder\]|source:|according to|cited/i.test(text) && !/\d+(?:\.\d+)?%/.test(text.replace(/\[placeholder\]/gi, ""))) return text;
  return text.replace(/\b\d+(?:\.\d+)?\s*%/g, "[placeholder]");
}

export function hasUnsourcedPercent(text: string) {
  const stripped = text.replace(/\[[^\]]*placeholder[^\]]*\]/gi, "");
  if (!/\d+(?:\.\d+)?\s*%/.test(stripped)) return false;
  return !/source:|according to|cited in/i.test(text);
}

function luminance(hex: string) {
  const raw = hex.replace("#", "");
  const n = Number.parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  const channels = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(a: string, b: string) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export function themeContrastOk(themeId?: string) {
  const theme = themeById(themeId);
  return contrastRatio(theme.ink, theme.bg) >= 4.5 && contrastRatio(theme.accent, theme.bg) >= 2.5;
}

export function allThemesContrast() {
  return (Object.keys(ENGINE_THEMES) as EngineThemeId[]).every((id) => contrastRatio(ENGINE_THEMES[id].ink, ENGINE_THEMES[id].bg) >= 4.5);
}

function safeLayout(value: string, previous?: LayoutId): LayoutId {
  const known = (LAYOUTS as readonly string[]).includes(value) ? (value as LayoutId) : "bullets";
  if (known !== previous) return known;
  const index = LAYOUTS.indexOf(known);
  return LAYOUTS[(index + 1) % LAYOUTS.length];
}

export function repairLayouts(slides: ExtraSlide[]) {
  let previous: LayoutId | undefined;
  return slides.map((slide) => {
    const layout = safeLayout(slide.layout, previous);
    previous = layout;
    return { ...slide, layout };
  });
}

function ensureVisual(slide: ExtraSlide, subject: string): ExtraSlide {
  const next = { ...slide, icon: slide.icon || "Sparkles" };
  if (next.layout === "chart" && !next.chart) {
    next.chart = { labels: ["Now", "Next", "Later"], values: [1, 2, 3], series: "[placeholder]", placeholder: true };
  }
  if (next.layout === "kpi" && !next.kpis?.length) {
    next.kpis = [
      { label: "Signal", value: "[placeholder]", note: "Attach a source before quoting a figure." },
      { label: "Owner", value: "Named", note: `Who carries ${subject}.` },
      { label: "Timing", value: "This quarter", note: "A window, not a fake count." },
    ];
  }
  if (next.layout === "timeline" && !next.steps?.length) {
    next.steps = [
      { label: "Now", text: `Name the current state of ${subject}.` },
      { label: "Next", text: "The first change the room can see." },
      { label: "Later", text: "What done looks like, without a fake date." },
    ];
  }
  if (next.layout === "table" && !next.table) {
    next.table = { headers: ["Item", "Note"], rows: [[subject, "Qualitative until a source is attached"], ["Open question", "[placeholder]"]] };
  }
  if ((next.layout === "quote") && !next.quote) {
    next.quote = `${subject} is worth doing only if the room can name the next owner.`;
    next.attribution = "Working line, not a citation";
  }
  if (next.layout === "cards" && !next.cards?.length) {
    next.cards = next.bullets.slice(0, 4).map((bullet, index) => ({ title: `Point ${index + 1}`, text: bullet, icon: next.icon }));
  }
  if (next.layout === "comparison" && !next.comparison) {
    next.comparison = { left: "Today", right: "Proposed", leftPoints: next.bullets.slice(0, 3), rightPoints: ["One owner", "One next step", "No invented metric"] };
  }
  if ((next.layout === "split" || next.layout === "fullbleed") && !next.image) {
    next.image = { url: "/studio/photos/meadow.webp", alt: subject, credit: "KibotAI studio photo" };
  }
  if (!next.notes) next.notes = `Say the title, then one example about ${subject}. Stop before you invent a number.`;
  return next;
}

export function reviewAndFix(deck: ExtraDeck, subject = deck.title): { deck: ExtraDeck; notes: string[] } {
  const notes: string[] = [];
  let slides = deck.slides.map((slide, index) => {
    const title = clipText(slide.title || subject || "Untitled", 75);
    if (title !== slide.title) notes.push(`Truncated title on slide ${index + 1}.`);
    const bullets = (slide.bullets || []).map((bullet) => clipText(scrubPercents(bullet), 120)).filter(Boolean).slice(0, 5);
    if ((slide.bullets || []).length > 5) notes.push(`Trimmed density on slide ${index + 1}.`);
    if (bullets.some((bullet, i) => bullet !== (slide.bullets || [])[i])) notes.push(`Scrubbed or shortened a line on slide ${index + 1}.`);
    if (title.replace(/…/g, "").trim().length < 8) {
      notes.push(`Strengthened a short title on slide ${index + 1}.`);
    }
    const strong = title.replace(/…/g, "").trim().length < 8 ? clipText(`${subject}: ${title}`.replace(/^:\s*/, ""), 75) : title;
    return ensureVisual({ ...slide, title: strong, bullets, kicker: clipText(slide.kicker || deck.tone || "Brief", 32) }, subject);
  });
  const before = slides.map((slide) => slide.layout).join(",");
  slides = repairLayouts(slides);
  if (slides.map((slide) => slide.layout).join(",") !== before) notes.push("Separated back-to-back layouts.");
  if (!themeContrastOk(deck.theme)) notes.push("Theme contrast was below 4.5:1; the named theme still renders and should be rechecked.");
  slides.forEach((slide, index) => {
    if (hasUnsourcedPercent(slide.bullets.join(" ") + slide.title)) notes.push(`Unsourced percent remained on slide ${index + 1}.`);
  });
  return { deck: { ...deck, slides, review: notes }, notes };
}
