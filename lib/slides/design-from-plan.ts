import { artworkSvg } from "@/lib/slides/artwork";
import type { ContentPlan, PlanSlide } from "@/lib/slides/content-plan";
import { layoutOrder, themeIdOf, uniqueSignature } from "@/lib/slides/design-signature";
import type { DesignedDeck, EngineSlide, LayoutId } from "@/lib/slides/engine/types";
import { qualityPass } from "@/lib/slides/deck-pro";

const LOOKS: LayoutId[] = ["split", "bullets", "process", "chart", "quote", "comparison", "timeline", "big-number"];

function layoutFor(slide: PlanSlide, planned: LayoutId, index: number, last: boolean): LayoutId {
  if (index === 0) return "title";
  if (last) return "close";
  if (slide.visual.kind === "chart") return "chart";
  if (slide.visual.kind === "diagram") return index % 2 === 0 ? "process" : "timeline";
  const look = LOOKS[index % LOOKS.length];
  return look === planned ? look : look;
}

export function designFromApprovedPlan(plan: ContentPlan, usedSignatures: string[], lockedTheme?: string): DesignedDeck {
  const design = uniqueSignature(plan.topic || plan.title, usedSignatures, lockedTheme);
  const theme = themeIdOf(design, plan.topic);
  const order = layoutOrder(design.seed, plan.slides.length);
  const slides: EngineSlide[] = plan.slides.map((item, index) => {
    const last = index === plan.slides.length - 1;
    const layout = layoutFor(item, order[index] ?? "bullets", index, last);
    const bullets = item.bullets.slice(0, 6);
    const chart = item.visual.chart
      ? { ...item.visual.chart, style: design.chart, placeholder: item.visual.chart.placeholder }
      : layout === "chart"
        ? { labels: ["Now", "Next", "Later"], values: [1, 2, 3], series: "[placeholder]", placeholder: true, style: design.chart }
        : undefined;
    const image = item.visual.kind === "image" || item.visual.kind === "artwork" || layout === "split" || layout === "title"
      ? {
        url: artworkSvg({ art: design.art, accent: design.accent, ink: design.ink, bg: design.bg, title: item.title }),
        alt: item.visual.caption,
        credit: item.visual.kind === "image" ? "Generated artwork until a provider image is attached" : `KibotAI ${design.art} artwork`,
      }
      : undefined;
    const steps = item.visual.kind === "diagram"
      ? [
        { label: "Now", text: item.visual.diagram || item.bullets[0] },
        { label: "Shift", text: item.bullets[1] || "Name the change." },
        { label: "Next", text: item.bullets[2] || "Name the owner." },
      ]
      : layout === "timeline"
        ? item.bullets.slice(0, 3).map((bullet, step) => ({ label: ["Now", "Next", "Later"][step] || "Step", text: bullet }))
        : undefined;
    return {
      id: item.id || `slide-${index + 1}`,
      layout,
      kicker: item.purpose.slice(0, 48),
      title: item.title.slice(0, 75),
      bullets,
      notes: item.notes,
      icon: "Sparkles",
      chart,
      steps,
      image,
    };
  });
  const built: DesignedDeck = {
    title: plan.title,
    theme,
    audience: plan.audience,
    goal: plan.goal,
    tone: plan.tone,
    tier: "local",
    motion: "fade",
    design: { ...design, signature: design.signature },
    sources: [{ title: "Content plan", note: "Figures stay [placeholder] until a source is attached." }],
    slides,
  };
  return qualityPass(built, { bg: design.bg, ink: design.ink }).deck;
}
