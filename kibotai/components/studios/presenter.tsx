"use client";

import { useEffect, useState } from "react";
import { SlideRenderer } from "@/components/studios/slide-renderer";
import type { DesignedDeck } from "@/lib/slides/engine/types";

export function Presenter({ deck }: { deck: DesignedDeck }) {
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const slide = deck.slides[index];
  const next = deck.slides[index + 1];

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === " ") setIndex((value) => Math.min(deck.slides.length - 1, value + 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
      if (event.key === "Home") setIndex(0);
      if (event.key === "End") setIndex(deck.slides.length - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [deck.slides.length]);

  if (!slide) return <p className="p-8">This deck has no slides.</p>;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="grid min-h-screen bg-ink text-white lg:grid-cols-[1fr_320px]">
      <div className="p-6">
        <div key={`${index}-${deck.motion || "fade"}`} style={{ animation: deck.motion === "none" ? undefined : `${deck.motion === "push" ? "kibotai-push" : deck.motion === "wipe" ? "kibotai-wipe" : deck.motion === "split" ? "kibotai-split" : "kibotai-in"} 0.45s ease` }}>
          <SlideRenderer slide={slide} themeId={deck.theme} design={deck.design} />
        </div>
        <p className="mt-3 text-sm text-white/70">{index + 1} / {deck.slides.length} · {clock} · arrows to move</p>
      </div>
      <aside className="border-l border-white/10 p-6">
        <p className="text-xs uppercase tracking-wide text-white/50">Speaker notes</p>
        <p className="mt-2 text-sm">{slide.notes || "No notes on this slide."}</p>
        {next ? (
          <div className="mt-8">
            <p className="text-xs uppercase tracking-wide text-white/50">Next</p>
            <div className="mt-2"><SlideRenderer slide={next} themeId={deck.theme} design={deck.design} animated={false} /></div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
