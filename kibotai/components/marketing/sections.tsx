"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { brand } from "@/lib/brand";
import { ProviderMark } from "@/components/models/provider-mark";
import { Button } from "@/components/ui/button";
import type { PublicModel } from "@/lib/catalog/public-models";

const PROVIDERS = ["OpenAI", "Anthropic", "Google", "xAI", "Groq", "Mistral", "DeepSeek", "OpenRouter"];

const EXAMPLES = [
  { title: "A linen launch still", detail: "Example · Image Studio", src: "/landing/landing-campaign.jpg" },
  { title: "Dawn road, no badge", detail: "Example · a short loop", src: "/landing/landing-road.jpg" },
  { title: "How photosynthesis works", detail: "Example · a class deck", src: "/landing/landing-leaf.jpg" },
  { title: "A quiet portfolio", detail: "Example · a homepage", src: "/landing/landing-portfolio.jpg" },
  { title: "Three answers, one prompt", detail: "Example · Compare", src: "" },
];

const FEATURES = [
  { title: "Auto mode", body: `${brand.routerName} picks a fast model for a short chat and a stronger one when the task asks for it.` },
  { title: "Consensus", body: "Compare keeps the three answers, then folds the overlap into one line you can edit." },
  { title: "Prompt Enhancer", body: "Enhance expands a short prompt in the composer before you send it. It does not call a model to do that." },
  { title: "Library", body: "Pictures, decks, docs, and sites you made stay in one list on this machine." },
  { title: "Experts", body: "A specialist keeps its own instructions, memory, and mascot." },
  { title: "Agents and team", body: "One agent can hand a task to another. A quoted result is not an approval." },
];

const FAQ = [
  { id: "start", label: "Getting started", items: [
    { q: "What do I need?", a: "Node, this source, and one provider key. npm install and npm run dev create the local database and a seeded account on the login screen." },
    { q: "What is the login for?", a: "This copy of the app. The sign-in screen shows the seeded local account. A provider key is what connects a model." },
  ] },
  { id: "models", label: "Models", items: [
    { q: "Where do the names on this page come from?", a: "The public OpenRouter catalog. If that list cannot be fetched, the page says so and does not invent names." },
    { q: "What shows up inside the app?", a: "Only models your saved key can call. Northstar can pick among those, or you can lock one." },
  ] },
  { id: "features", label: "Features", items: [
    { q: "What can I make without a key?", a: "Slides and websites can draft locally. Chat, images, and video need a key that supports that job, and the studio says so when it does not." },
    { q: "What does Enhance do?", a: "It rewrites the composer text with an audience, a format, and a constraint. You can edit that before send." },
  ] },
  { id: "keys", label: "Keys and usage", items: [
    { q: "How do keys work?", a: "You paste a provider key in Settings. It is checked live, stored encrypted, and later responses show only the last four characters." },
    { q: "What does usage mean here?", a: "The workspace counts tokens locally so you can see activity. It is not an invoice." },
  ] },
  { id: "privacy", label: "Privacy and control", items: [
    { q: "Where do keys live?", a: "Encrypted in the local database. API responses show the provider and the last four characters." },
    { q: "What leaves the machine?", a: "Requests to the providers you enabled, and the public model catalog on this page. The enterprise note on this page is not sent anywhere." },
  ] },
];

function GitMark() {
  return <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden><path fill="currentColor" d="M8 0a8 8 0 0 0-2.5 15.6c.4 0 .5-.2.5-.4v-1.5c-2 .4-2.5-.9-2.5-.9-.3-.8-.8-1-.8-1-.7-.4 0-.4 0-.4.7.1 1.1.7 1.1.7.6 1.1 1.6.8 2 .6.1-.5.3-.8.5-1-1.6-.2-3.3-.8-3.3-3.6 0-.8.3-1.4.7-1.9-.1-.2-.3-1 .1-2 0 0 .6-.2 2 .7a7 7 0 0 1 3.6 0c1.4-.9 2-.7 2-.7.4 1 .2 1.8.1 2 .5.5.7 1.1.7 1.9 0 2.8-1.7 3.4-3.3 3.6.3.2.5.7.5 1.4v2.1c0 .2.1.5.5.4A8 8 0 0 0 8 0" /></svg>;
}

export function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: reduce ? 0 : 0.45 }}>{children}</motion.div>;
}

export function Trust() {
  return (
    <Reveal className="pt-16 text-center">
      <h2 className="text-sm font-medium text-[#555]">Works with the providers you already use</h2>
      <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm font-semibold tracking-tight text-black/45">
        {PROVIDERS.map((name) => <li key={name}>{name}</li>)}
      </ul>
    </Reveal>
  );
}

export function Models({ models }: { models: PublicModel[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const rows = [0, 1, 2].map((row) => models.filter((_, index) => index % 3 === row));
  const heading = models.length >= 100 ? "100+ leading AI models. All right here." : "Leading AI models. All right here.";
  return (
    <Reveal>
      <section id="models" className="scroll-mt-24 pt-16" aria-labelledby="models-heading">
        <h2 id="models-heading" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">{heading}</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-[#555]">{models.length ? `${models.length} names from the live OpenRouter catalog. Provider prefixes and batch or free copies are folded out. Nothing here is a made-up model.` : "The public catalog could not be loaded. Nothing here is invented."}</p>
        <div className="mt-8 space-y-3">
          {rows.map((row, index) => (
            <div key={index} className="marquee-fade overflow-hidden" onMouseEnter={() => setHovered(index)} onMouseLeave={() => setHovered((current) => current === index ? null : current)}>
              <div className={`marquee-track ${index === 1 ? "marquee-right" : index === 2 ? "marquee-slow" : "marquee-left"} ${hovered === index ? "is-paused" : ""}`}>
                {[...row, ...row].map((model, pill) => (
                  <span key={`${model.name}-${pill}`} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-3 text-sm shadow-sm">
                    <ProviderMark provider={model.provider} size={22} />
                    {model.name}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </Reveal>
  );
}

export function Community() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (reduce || paused) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % EXAMPLES.length), 4000);
    return () => window.clearTimeout(timer);
  }, [index, paused, reduce]);
  return (
    <Reveal className="pt-20" >
      <section aria-labelledby="community-heading" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <h2 id="community-heading" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">Built in the open.</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-[#555]">These cards are examples of what the studios make. They are not reviews, and there is no star count.</p>
        <div className="relative mx-auto mt-8 h-80 max-w-3xl overflow-hidden">
          {EXAMPLES.map((card, cardIndex) => {
            let delta = cardIndex - index;
            if (delta > EXAMPLES.length / 2) delta -= EXAMPLES.length;
            if (delta < -EXAMPLES.length / 2) delta += EXAMPLES.length;
            if (Math.abs(delta) > 1) return null;
            return (
              <article key={card.title} className="absolute left-1/2 top-0 w-64 rounded-[24px] border border-line bg-white p-3 shadow-[var(--shadow)] sm:w-80" style={{ transform: `translateX(calc(-50% + ${delta * 78}%)) scale(${delta === 0 ? 1 : 0.85})`, opacity: delta === 0 ? 1 : 0.5, transition: reduce ? undefined : "transform 300ms ease-in-out, opacity 300ms ease-in-out", zIndex: delta === 0 ? 2 : 1 }}>
                {card.src ? (
                  // Local sample stills, lazy-loaded. next/image is unnecessary for these static files.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={card.src} alt="" className="h-40 w-full rounded-2xl object-cover" loading="lazy" />
                ) : <div className="grid h-40 grid-cols-3 gap-1 rounded-2xl bg-[#16181d] p-2 text-[10px] text-white"><span className="rounded bg-white/10 p-1">A</span><span className="rounded bg-white/10 p-1">B</span><span className="rounded bg-white/10 p-1">C</span></div>}
                <p className="mt-3 font-medium">{card.title}</p>
                <p className="text-xs text-[#555]">{card.detail}</p>
              </article>
            );
          })}
        </div>
        <div className="mt-2 flex justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIndex((value) => (value + EXAMPLES.length - 1) % EXAMPLES.length)} aria-label="Previous example">←</Button>
          <Button variant="outline" size="sm" onClick={() => setIndex((value) => (value + 1) % EXAMPLES.length)} aria-label="Next example">→</Button>
          <Button variant="outline" size="sm"><GitMark /> Star on GitHub</Button>
        </div>
        <p className="mt-2 text-center text-xs text-[#555]">No public star count is shown. This copy runs from the source you already have.</p>
      </section>
    </Reveal>
  );
}

export function FeatureGrid() {
  const reduce = useReducedMotion();
  return (
    <section className="pt-20" aria-labelledby="features-heading">
      <h2 id="features-heading" className="text-center text-3xl font-bold tracking-tight sm:text-5xl">Everything you need to work in one place.</h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature, index) => (
          <motion.article key={feature.title} className="rounded-[24px] border border-line bg-white p-5 transition-transform duration-[var(--motion)] hover:-translate-y-1" initial={reduce ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: reduce ? 0 : index * 0.06 }}>
            <h3 className="font-semibold">{feature.title}</h3>
            <p className="mt-2 text-sm text-[#555]">{feature.body}</p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

export function Faq() {
  const [category, setCategory] = useState(FAQ[0].id);
  const [open, setOpen] = useState(0);
  const reduce = useReducedMotion();
  const group = FAQ.find((item) => item.id === category) ?? FAQ[0];
  return (
    <section id="faqs" className="scroll-mt-24 pt-20" aria-labelledby="faq-heading">
      <h2 id="faq-heading" className="text-3xl font-bold tracking-tight">FAQs</h2>
      <div className="mt-6 grid gap-6 lg:grid-cols-[3fr_7fr]">
        <nav className="space-y-1" aria-label="FAQ categories">
          {FAQ.map((item) => <button key={item.id} type="button" aria-pressed={item.id === category} className={`block h-11 w-full rounded-full px-4 text-left text-sm ${item.id === category ? "bg-black text-white" : ""}`} onClick={() => { setCategory(item.id); setOpen(0); }}>{item.label}</button>)}
        </nav>
        <div>
          {group.items.map((item, index) => (
            <div key={item.q} className="border-b border-line">
              <button type="button" className="flex w-full items-center justify-between py-4 text-left font-medium" aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}>{item.q}<span aria-hidden>{open === index ? "–" : "+"}</span></button>
              <AnimatePresence initial={false}>
                {open === index ? <motion.p initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? undefined : { height: 0, opacity: 0 }} className="overflow-hidden pb-4 text-sm text-[#555]">{item.a}</motion.p> : null}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Enterprise({ count }: { count: number }) {
  const reduce = useReducedMotion();
  const usageTarget = 12840;
  const [usage, setUsage] = useState(reduce ? usageTarget : 0);
  const [shown, setShown] = useState(reduce ? count : 0);
  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1200);
      setUsage(Math.round(usageTarget * t));
      setShown(Math.round(count * t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { frame = requestAnimationFrame(tick); observer.disconnect(); }
    }, { threshold: 0.4 });
    const node = document.getElementById("enterprise");
    if (node) observer.observe(node);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [count, reduce]);
  return (
    <section id="enterprise" className="scroll-mt-24 mt-20 grid gap-8 rounded-[28px] bg-[#0A2E20] p-6 text-white sm:p-10 lg:grid-cols-2">
      <div>
        <p className="text-sm text-white/70">{brand.name} for teams</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Bring every model you use to the team.</h2>
        <ul className="mt-4 space-y-2 text-sm text-white/80">
          <li>Sign-in you host, and a short onboarding note</li>
          <li>Self-hosting, with keys in your database</li>
          <li>An audit trail of what was asked and which model answered</li>
        </ul>
        <a href="#faqs" className="mt-6 inline-flex h-12 items-center rounded-full bg-emerald px-5 text-white">Explore more →</a>
      </div>
      <div className="rounded-[24px] bg-white/10 p-6">
        <p className="text-sm text-white/70">Token usage</p>
        <p className="mt-2 text-4xl font-bold tabular-nums">{usage.toLocaleString()}</p>
        <p className="text-xs text-white/60">Example figure for the mock. Not live usage.</p>
        <p className="mt-6 text-sm text-white/70">Models available</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{count ? shown : "—"}</p>
        <p className="mt-2 text-xs text-white/60">Counted from the catalog loaded on this page.</p>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 pb-10" id="get-kibotai">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto font-semibold">Get {brand.name}</p>
        <Button variant="outline" size="sm"><GitMark /> GitHub</Button>
        <Button variant="outline" size="sm" asChild><a href="#get-kibotai">Self-host</a></Button>
        <Button variant="outline" size="sm" asChild><a href="#get-kibotai">Windows</a></Button>
      </div>
      <p className="mt-3 max-w-xl text-sm text-[#555]">On Windows: npm install, then npm run dev. Open http://127.0.0.1:47231. The seeded login is printed on the sign-in screen.</p>
      <p className="mt-8 bg-gradient-to-b from-black to-white bg-clip-text text-center text-[18vw] font-bold leading-none text-transparent" aria-hidden>{brand.name}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[#555]">
        <nav className="flex gap-4"><a href="#faqs">Privacy</a><a href="#faqs">Terms</a><a href="#get-kibotai">Docs</a><a href="#get-kibotai">GitHub</a></nav>
        <p>No social account is linked from this page.</p>
      </div>
      <p className="mt-4 text-xs text-[#555]">{brand.name} does not show reviews or user counts.</p>
    </footer>
  );
}
