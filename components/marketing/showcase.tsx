"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Clapperboard, Columns2, Globe, Image as ImageIcon, Presentation, Search } from "lucide-react";
import { ProviderMark } from "@/components/models/provider-mark";
import type { PublicModel } from "@/lib/catalog/public-models";

const FEATURES = [
  { id: "compare", name: "Compare", icon: Columns2, title: "Ask once. Read three answers.", body: "The same prompt streams across three models, then you can fold them into one line.", href: "/compare", cta: "Compare models" },
  { id: "websites", name: "Website Builder", icon: Globe, title: "A site, section by section.", body: "Pick a section in the sidebar and watch the page update beside it.", href: "/websites", cta: "Start a site" },
  { id: "slides", name: "Slides", icon: Presentation, title: "A deck you can still edit.", body: "The outline lands as slides, with the layout tools sitting on the canvas.", href: "/slides", cta: "Draft a deck" },
  { id: "video", name: "Video Studio", icon: Clapperboard, title: "From a prompt node to a clip.", body: "Describe the shot. The graph points at Generate, and the frames play behind it.", href: "/videos", cta: "Open Video Studio" },
  { id: "images", name: "Image Studio", icon: ImageIcon, title: "Keep editing after the picture.", body: "Background, object, and style stay on the same canvas as the image.", href: "/images", cta: "Open Image Studio" },
  { id: "research", name: "Deep Research", icon: Search, title: "A report built in the open.", body: "Sources are read, then weighed, then written into a brief you can check.", href: "/research", cta: "Start research" },
] as const;

const RING = 2 * Math.PI * 22;

export function Showcase({ models }: { models: PublicModel[] }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const feature = FEATURES[active];
  const Icon = feature.icon;

  return (
    <section className="relative z-10 -mt-16 rounded-[28px] bg-gradient-to-br from-[#C9F4EA] to-[#D7EBFA] p-4 sm:p-8" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)} aria-label="Product demo">
      <div className="relative z-20 flex justify-between gap-1 overflow-x-auto pb-3 sm:justify-center sm:gap-5" role="tablist">
        {FEATURES.map((item, index) => {
          const ItemIcon = item.icon;
          const selected = index === active;
          return (
            <button key={item.id} type="button" role="tab" aria-selected={selected} className="relative flex w-[4.4rem] shrink-0 flex-col items-center text-center text-[10px] leading-tight text-ink sm:w-24 sm:text-xs" onClick={() => setActive(index)}>
              <span className={`relative inline-flex h-12 w-12 items-center justify-center rounded-2xl sm:h-14 sm:w-14 ${selected ? "bg-white text-ink shadow-sm" : "border border-white/70 bg-white/15 text-ink/80"}`}>
                {selected ? (
                  <svg className="pointer-events-none absolute inset-0 -rotate-90" viewBox="0 0 48 48" aria-hidden>
                    <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.2" />
                    <circle key={item.id} cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={RING} strokeDashoffset={reduce ? 0 : RING} className={reduce ? "" : `progress-ring ${paused ? "is-paused" : ""}`} onAnimationEnd={() => { if (!reduce && !paused) setActive((value) => (value + 1) % FEATURES.length); }} />
                  </svg>
                ) : null}
                <ItemIcon className="h-5 w-5" aria-hidden />
              </span>
              <span className="mt-1">{item.name}</span>
              {selected ? <span aria-hidden className="absolute bottom-0 left-1/2 z-20 h-3 w-3 -translate-x-1/2 translate-y-full rotate-45 bg-white" /> : null}
            </button>
          );
        })}
      </div>
      <div className="grid items-center gap-6 overflow-hidden rounded-[24px] bg-white p-6 shadow-[var(--shadow)] lg:grid-cols-[2fr_3fr] lg:p-8">
        <AnimatePresence mode="wait">
          <motion.div key={feature.id} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: reduce ? 0 : 0.15 }}>
            <p className="inline-flex items-center gap-2 text-sm text-[#555]"><Icon className="h-4 w-4" aria-hidden /> {feature.name}</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{feature.title}</h2>
            <p className="mt-3 max-w-sm text-[#555]">{feature.body}</p>
            <Link href={feature.href} className="mt-6 inline-flex h-12 items-center rounded-full bg-black px-5 text-white">{feature.cta} →</Link>
          </motion.div>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.div key={`${feature.id}-preview`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: reduce ? 0 : 0.15 }}>
            <Preview id={feature.id} models={models.slice(0, 3)} reduce={Boolean(reduce)} />
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

function Preview({ id, models, reduce }: { id: string; models: PublicModel[]; reduce: boolean }) {
  if (id === "compare") return <ComparePreview models={models} reduce={reduce} />;
  if (id === "websites") return <SitePreview />;
  if (id === "slides") return <SlidePreview />;
  if (id === "video") return <VideoPreview reduce={reduce} />;
  if (id === "images") return <ImagePreview />;
  return <ResearchPreview reduce={reduce} />;
}

const LINES = [
  "Lead with the wash. Linen gets softer, not stiffer.",
  "Name the flax, and who the sheet is for.",
  "One line: the sheet that improves in the wash.",
];

function ComparePreview({ models, reduce }: { models: PublicModel[]; reduce: boolean }) {
  const columns = models.length >= 3 ? models : [
    { name: "First model", provider: "openai" },
    { name: "Second model", provider: "google" },
    { name: "Third model", provider: "anthropic" },
  ];
  const [counts, setCounts] = useState(reduce ? LINES.map((line) => line.length) : [0, 0, 0]);
  useEffect(() => {
    if (reduce) return;
    setCounts([0, 0, 0]);
    const timers: number[] = [];
    [350, 1150, 1950].forEach((delay, index) => {
      timers.push(window.setTimeout(() => {
        const tick = window.setInterval(() => {
          setCounts((current) => {
            if (current[index] >= LINES[index].length) { window.clearInterval(tick); return current; }
            const next = [...current];
            next[index] += 1;
            return next;
          });
        }, 48);
        timers.push(tick);
      }, delay));
    });
    return () => timers.forEach((timer) => window.clearInterval(timer));
  }, [reduce]);
  return (
    <div className="min-h-72 rounded-2xl bg-[#16181d] p-4 text-sm text-white" aria-hidden>
      <p className="mb-3 text-xs text-white/60">Prompt · Write the first line for a linen shop.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {columns.map((model, index) => (
          <article key={model.name} className="rounded-xl bg-white/5 p-3">
            <p className="mb-2 flex items-center gap-2 text-xs"><ProviderMark provider={model.provider} size={16} /><span className="truncate">{model.name}</span></p>
            <p className="min-h-16 text-white/80">{LINES[index].slice(0, counts[index])}{counts[index] < LINES[index].length && !reduce ? <span className="stream-caret ml-0.5 inline-block h-3 w-0.5 bg-white align-middle" /> : null}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function SitePreview() {
  const [section, setSection] = useState("Hero");
  useEffect(() => {
    const timer = window.setInterval(() => setSection((current) => (current === "Hero" ? "Story" : current === "Story" ? "Shop" : "Hero")), 4500);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="grid min-h-72 overflow-hidden rounded-2xl bg-[#16181d] text-white sm:grid-cols-[140px_1fr]" aria-hidden>
      <aside className="border-r border-white/10 p-3 text-sm">
        {["Hero", "Story", "Shop"].map((item) => <p key={item} className={`rounded-lg px-2 py-1.5 ${section === item ? "bg-white text-black" : "text-white/70"}`}>{item}</p>)}
      </aside>
      <div className="bg-[#F7F4EE] p-4 text-ink">
        <p className="text-xs text-[#555]">{section}</p>
        <p className="mt-2 text-xl font-semibold">{section === "Shop" ? "Folded goods" : section === "Story" ? "Washed, then softer" : "Harbor linen"}</p>
        <div className="mt-3 h-16 rounded-xl bg-[#E7D3C4]" />
      </div>
    </div>
  );
}

function SlidePreview() {
  return (
    <div className="relative min-h-72 rounded-2xl bg-[#F3F4F6] p-4" aria-hidden>
      <div className="absolute left-1/2 top-3 flex -translate-x-1/2 gap-1 rounded-full bg-white px-2 py-1 text-[11px] shadow-sm">
        <span className="rounded-full bg-black px-2 py-1 text-white">Title</span>
        <span className="px-2 py-1">Align</span>
        <span className="px-2 py-1">Layout</span>
      </div>
      <div className="mx-auto mt-10 max-w-md rounded-xl bg-white p-6 shadow-sm">
        <p className="text-xs tracking-wide text-[#555]">01</p>
        <h3 className="mt-2 text-2xl font-bold">Marketing strategy</h3>
        <ul className="mt-3 space-y-1 text-sm text-[#555]"><li>One audience</li><li>One offer</li><li>One proof</li></ul>
      </div>
    </div>
  );
}

function VideoPreview({ reduce }: { reduce: boolean }) {
  return (
    <div className="relative min-h-72 overflow-hidden rounded-2xl bg-[#16181d]" aria-hidden>
      <video className="absolute inset-0 h-full w-full object-cover opacity-70" src="/landing/road.mp4" muted loop autoPlay={!reduce} playsInline preload="none" />
      <div className="relative flex h-full min-h-72 items-center justify-center gap-3 p-4 text-xs text-white">
        <div className="rounded-2xl border border-white/40 bg-black/50 px-3 py-3">Prompt<br />Dawn road, no logos</div>
        <span aria-hidden>→</span>
        <div className="rounded-2xl border border-white bg-black/60 px-3 py-3">Generate video</div>
      </div>
    </div>
  );
}

function ImagePreview() {
  const [tool, setTool] = useState("Background");
  return (
    <div className="min-h-72 rounded-2xl bg-[#16181d] p-3 text-white" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/landing/landing-road.jpg" alt="" className="h-48 w-full rounded-xl object-cover" loading="lazy" />
      <div className="mt-3 flex gap-2 text-xs">
        {["Background", "Object", "Style"].map((item) => <button type="button" key={item} className={`h-8 rounded-full px-3 ${tool === item ? "bg-white text-black" : "border border-white/30"}`} onClick={() => setTool(item)}>{item}</button>)}
      </div>
    </div>
  );
}

const RESEARCH = ["Reading sources", "Analyzing data", "Writing the brief"];

function ResearchPreview({ reduce }: { reduce: boolean }) {
  const [done, setDone] = useState(reduce ? 3 : 0);
  useEffect(() => {
    if (reduce) return;
    setDone(0);
    const timers = [900, 1800, 2700].map((delay, index) => window.setTimeout(() => setDone(index + 1), delay));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [reduce]);
  return (
    <div className="min-h-72 rounded-2xl bg-[#16181d] p-4 text-sm text-white" aria-hidden>
      <ul className="space-y-2">
        {RESEARCH.map((item, index) => <li key={item} className={index < done ? "text-emerald" : "text-white/40"}>{index < done ? "✓" : "○"} {item}</li>)}
      </ul>
      {done >= 3 ? <p className="mt-4 rounded-xl bg-white/10 p-3 text-white/80">Brief: name the flax, the buyer, and the one line they should remember.</p> : null}
    </div>
  );
}
