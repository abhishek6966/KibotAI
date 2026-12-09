import { elementsFromOutline, normalizeElement, speakerNote, type SlideOutline } from "@/lib/slides/outline";

export type SlidePatch = {
  slideId: string;
  title?: string;
  bullets?: string[];
  notes?: string;
  elements?: SlideOutline["elements"];
};

export function parseSlideTag(text: string) {
  const match = text.match(/@slide-(\d+)(?:\/([\w-]+))?/i);
  if (!match) return null;
  return { index: Number(match[1]) - 1, part: match[2]?.toLowerCase() ?? "" };
}

/** A structured edit for one slide. No model call. The plan names the presentation move. */
export function planSlideEdit(slide: SlideOutline, request: string): { plan: string; patch: SlidePatch } {
  const ask = request.toLowerCase();
  const elements = elementsFromOutline(slide);
  if (ask.includes("note")) {
    return { plan: "Write speaker notes from the title and the first point. The slide objects stay put.", patch: { slideId: slide.id, notes: speakerNote(slide, request) } };
  }
  if (ask.includes("chart")) {
    const values = (request.match(/\d+/g) ?? ["4", "7", "5"]).slice(0, 6).map(Number);
    return {
      plan: "Add a bar chart on this slide only, using the numbers in the request.",
      patch: { slideId: slide.id, elements: [...elements, normalizeElement({ id: crypto.randomUUID(), kind: "chart", x: 48, y: 28, w: 42, h: 40, values, chart: "bar", text: "Series" })] },
    };
  }
  if (ask.includes("diagram")) {
    return {
      plan: "Convert the points into three labeled boxes, left to right.",
      patch: {
        slideId: slide.id,
        elements: [
          normalizeElement({ id: `${slide.id}_title`, kind: "text", x: 6, y: 6, w: 88, h: 14, text: slide.title, fontSize: 28, bold: true }),
          ...slide.bullets.slice(0, 3).map((bullet, index) => normalizeElement({ id: crypto.randomUUID(), kind: "shape", shape: "callout", x: 6 + index * 30, y: 32, w: 26, h: 28, text: bullet, fill: "E7F6EF", fontSize: 14 })),
        ],
      },
    };
  }
  if (ask.includes("restyle") || ask.includes("theme")) {
    return {
      plan: "Restyle text on this slide to the Harbor ink and accent. Other slides are untouched.",
      patch: { slideId: slide.id, elements: elements.map((element) => element.kind === "text" ? { ...element, color: "102027", fontFamily: "Calibri" } : element) },
    };
  }
  const title = slide.title.replace(/\s+/g, " ").trim();
  const bullets = slide.bullets.map((bullet) => bullet.replace(/\s+/g, " ").trim()).filter(Boolean);
  return {
    plan: "Rewrite the copy on this slide: shorter title, one idea per line.",
    patch: { slideId: slide.id, title: title.length > 48 ? `${title.slice(0, 45).trim()}…` : title, bullets: bullets.length ? bullets : ["Add one concrete point."] },
  };
}

export function applySlidePatch(slides: SlideOutline[], patch: SlidePatch): SlideOutline[] {
  return slides.map((slide) => {
    if (slide.id !== patch.slideId) return slide;
    const next = { ...slide, title: patch.title ?? slide.title, bullets: patch.bullets ?? slide.bullets, notes: patch.notes ?? slide.notes, elements: patch.elements ?? slide.elements };
    if (patch.title || patch.bullets) {
      const elements = elementsFromOutline(next).map((element) => {
        if (element.id.endsWith("_title") && patch.title) return { ...element, text: patch.title };
        return element;
      });
      if (!patch.elements) next.elements = elements;
    }
    return next;
  });
}
