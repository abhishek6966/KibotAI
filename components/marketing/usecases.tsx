"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

type Media = "image" | "video" | "compare" | "site" | "slides" | "research";
type Item = { id: string; title: string; body: string; media: Media; src?: string; steps: string[] };

const PERSONAS: { id: string; label: string; items: Item[] }[] = [
  {
    id: "marketers",
    label: "Marketers",
    items: [
      { id: "m1", title: "Campaign visuals", body: "A still life for the launch, generated here, then cropped on the same canvas.", media: "image", src: "/landing/landing-campaign.jpg", steps: ["Gathering assets", "Setting the light", "Rendering the still"] },
      { id: "m2", title: "Marketing videos", body: "A three-second loop of the same scene, with no stock logo in frame.", media: "video", src: "/landing/campaign.mp4", steps: ["Reading the shot", "Rendering frames"] },
      { id: "m3", title: "Landing pages", body: "One offer, one proof, and a page you can preview before you publish.", media: "site", steps: ["Writing copy", "Laying out", "Previewing"] },
    ],
  },
  {
    id: "professionals",
    label: "Professionals",
    items: [
      { id: "p1", title: "Sharpen answers", body: "Interview prep, asked once, read across three models.", media: "compare", steps: ["Sending the prompt", "Streaming answers", "Lining them up"] },
      { id: "p2", title: "Research the room", body: "A short brief: who is in the meeting, and what they already know.", media: "research", steps: ["Reading sources", "Analyzing data", "Writing the brief"] },
      { id: "p3", title: "Publish case studies", body: "Turn the brief into a page a client can open.", media: "site", steps: ["Gathering proof", "Writing copy", "Laying out"] },
    ],
  },
  {
    id: "students",
    label: "Students",
    items: [
      { id: "s1", title: "Class presentations", body: "An outline, then a deck: How photosynthesis works.", media: "slides", steps: ["Outlining", "Writing slides", "Placing the diagram"] },
      { id: "s2", title: "Research and write", body: "A sourced note you can edit, not a pasted essay.", media: "research", steps: ["Reading sources", "Checking claims", "Drafting the note"] },
      { id: "s3", title: "Compare concepts", body: "Three explanations of the same idea, side by side.", media: "compare", steps: ["Sending the prompt", "Streaming answers", "Lining them up"] },
    ],
  },
  {
    id: "founders",
    label: "Founders",
    items: [
      { id: "f1", title: "Investor updates", body: "One update, three drafts, so you can see what each model stresses.", media: "compare", steps: ["Sending the prompt", "Streaming drafts", "Lining them up"] },
      { id: "f2", title: "Investor decks", body: "A short deck from the update, still editable.", media: "slides", steps: ["Outlining", "Writing slides", "Checking the numbers"] },
      { id: "f3", title: "Research your raise", body: "A brief on the room you are walking into.", media: "research", steps: ["Reading sources", "Analyzing data", "Writing the brief"] },
    ],
  },
  {
    id: "creators",
    label: "Creators",
    items: [
      { id: "c1", title: "Images for anything", body: "A dawn road, made for this page, with no badge on the car.", media: "image", src: "/landing/landing-road.jpg", steps: ["Gathering the scene", "Rendering", "Checking the frame"] },
      { id: "c2", title: "Videos for anything", body: "The same road, as a short loop.", media: "video", src: "/landing/road.mp4", steps: ["Reading the shot", "Rendering frames"] },
      { id: "c3", title: "Portfolio website", body: "A quiet homepage for the work, not a template with someone else's name.", media: "site", steps: ["Writing copy", "Laying out", "Previewing"] },
    ],
  },
];

const CIRC = 88;

export function UseCases() {
  const reduce = useReducedMotion();
  const [persona, setPersona] = useState(0);
  const [item, setItem] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = PERSONAS[persona];
  const active = current.items[item];

  function advance() {
    setItem((index) => {
      if (index < current.items.length - 1) return index + 1;
      setPersona((value) => (value + 1) % PERSONAS.length);
      return 0;
    });
  }

  return (
    <section className="scroll-mt-24 pt-20" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-labelledby="usecases-heading">
      <h2 id="usecases-heading" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">More finished work.<br />Without ten separate tools.</h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-[#555]">Chat, pictures, video, decks, sites, and research stay in one workspace. You bring the keys.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Who it is for">
        {PERSONAS.map((entry, index) => (
          <button key={entry.id} type="button" role="tab" aria-selected={index === persona} className={`h-10 rounded-full px-4 text-sm ${index === persona ? "bg-black text-white" : "border border-line bg-white"}`} onClick={() => { setPersona(index); setItem(0); }}>{entry.label}</button>
        ))}
      </div>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
        <div>
          {current.items.map((entry, index) => {
            const open = index === item;
            return (
              <div key={entry.id} className="border-b border-line">
                <button type="button" className="flex w-full items-center gap-3 py-4 text-left" aria-expanded={open} onClick={() => setItem(index)}>
                  <span className="flex-1 font-medium">{entry.title}</span>
                  <Ring active={open} reduce={Boolean(reduce)} paused={paused} onDone={() => { if (!reduce && !paused && open) advance(); }} />
                </button>
                <AnimatePresence initial={false}>
                  {open ? (
                    <motion.p key="body" initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? undefined : { height: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : 0.25 }} className="overflow-hidden pb-4 text-sm text-[#555]">{entry.body}</motion.p>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
        <div className="min-h-80 rounded-[24px] bg-[#F3F4F6] p-4">
          <MediaPanel key={active.id} item={active} reduce={Boolean(reduce)} />
        </div>
      </div>
    </section>
  );
}

function Ring({ active, reduce, paused, onDone }: { active: boolean; reduce: boolean; paused: boolean; onDone: () => void }) {
  if (!active) return <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-transparent" aria-hidden>○</span>;
  if (reduce) return <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald text-xs text-white" aria-hidden>✓</span>;
  return (
    <span className="relative inline-flex h-8 w-8 items-center justify-center" aria-hidden>
      <svg className="-rotate-90" viewBox="0 0 36 36" width="32" height="32">
        <circle cx="18" cy="18" r="14" fill="none" stroke="#E5E7EB" strokeWidth="3" />
        <circle cx="18" cy="18" r="14" fill="none" stroke="#10B981" strokeWidth="3" strokeDasharray={CIRC} strokeDashoffset={CIRC} className={`usecase-ring ${paused ? "is-paused" : ""}`} onAnimationEnd={onDone} />
      </svg>
    </span>
  );
}

function MediaPanel({ item, reduce }: { item: Item; reduce: boolean }) {
  const [step, setStep] = useState(reduce ? 99 : 0);
  useEffect(() => {
    if (reduce) return;
    setStep(0);
    const timers = item.steps.map((_, index) => window.setTimeout(() => setStep(index + 1), 1300 * (index + 1)));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [item, reduce]);
  const ready = reduce || step >= item.steps.length;
  return (
    <div>
      <ol className="mb-3 space-y-1 text-sm">
        {item.steps.map((label, index) => <li key={label} className={index < step || reduce ? "text-ink" : "text-[#555]"}>{index < step || reduce ? "✓" : "·"} {label}</li>)}
      </ol>
      <div className="relative min-h-56 overflow-hidden rounded-2xl bg-white">
        {!ready && item.media === "video" ? <p className="absolute inset-0 grid place-items-center text-sm text-[#555]">Rendering the loop…</p> : null}
        {!ready && item.media !== "video" ? <div className="absolute inset-0 animate-pulse bg-[#E5E7EB]" /> : null}
        <div className={`transition-opacity duration-200 ${ready ? "opacity-100" : "opacity-0"}`}>
          {item.media === "image" && item.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.src} alt="" className="h-56 w-full object-cover" loading="lazy" />
          ) : null}
          {item.media === "video" && item.src ? <video className="h-56 w-full object-cover" src={ready ? item.src : undefined} muted loop autoPlay={ready && !reduce} playsInline preload="none" /> : null}
          {item.media === "site" ? <div className="p-6"><p className="text-xs text-[#555]">Preview</p><p className="mt-2 text-2xl font-bold">Harbor linen</p><div className="mt-3 h-16 rounded-xl bg-[#E7D3C4]" /></div> : null}
          {item.media === "slides" ? <div className="p-6"><p className="text-xs text-[#555]">Slide 01</p><p className="mt-2 text-2xl font-bold">How photosynthesis works</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/landing/landing-leaf.jpg" alt="" className="mt-3 h-28 w-full rounded-xl object-cover" loading="lazy" />
          </div> : null}
          {item.media === "compare" ? <div className="grid gap-2 p-4 sm:grid-cols-3">{["Name the audience.", "Start with the constraint.", "Keep one example."].map((line) => <p key={line} className="rounded-xl bg-[#16181d] p-3 text-sm text-white">{line}</p>)}</div> : null}
          {item.media === "research" ? <div className="p-6"><p className="text-xs text-[#555]">Brief</p><p className="mt-2 font-medium">Three facts, one recommendation, sources named.</p></div> : null}
        </div>
      </div>
    </div>
  );
}
