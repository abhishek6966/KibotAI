import type { DesignedDeck, EngineSlide } from "@/lib/slides/engine/types";
import { artworkSvg } from "@/lib/slides/artwork";

export function slideIndexFromInstruction(instruction: string, count: number) {
  const match = instruction.match(/slide\s+(\d+)/i);
  if (!match) return null;
  const index = Number(match[1]) - 1;
  if (index < 0 || index >= count) return null;
  return index;
}

function visualise(slide: EngineSlide, accent = "#0F766E"): EngineSlide {
  return {
    ...slide,
    layout: slide.layout === "title" || slide.layout === "close" ? slide.layout : "image-led",
    image: slide.image ?? {
      url: artworkSvg({ art: "geometric", accent, ink: "#111111", bg: "#ffffff", title: slide.title }),
      alt: slide.title,
      credit: "Deck artwork",
    },
    bullets: slide.bullets.slice(0, 3),
  };
}

/** Deterministic edit used when no chat model is connected. */
export function editDeckLocally(deck: DesignedDeck, instruction: string, slideIndex?: number | null): { deck: DesignedDeck; reply: string } {
  const index = slideIndex ?? slideIndexFromInstruction(instruction, deck.slides.length);
  const text = instruction.toLowerCase();
  const touch = (slide: EngineSlide): EngineSlide => {
    if (/more visual|picture|image|illustrat/.test(text)) return visualise(slide, deck.design?.accent);
    if (/shorter|fewer|tighten/.test(text)) return { ...slide, bullets: slide.bullets.slice(0, 3).map((bullet) => bullet.split(" ").slice(0, 12).join(" ")) };
    if (/quote/.test(text)) return { ...slide, layout: "quote" };
    return slide;
  };
  if (index === null) {
    return {
      deck: { ...deck, slides: deck.slides.map(touch) },
      reply: "Updated every slide from the instruction.",
    };
  }
  return {
    deck: { ...deck, slides: deck.slides.map((slide, item) => item === index ? touch(slide) : slide) },
    reply: `Updated slide ${index + 1}.`,
  };
}
