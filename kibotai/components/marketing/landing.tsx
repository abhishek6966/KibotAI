"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import type { PublicModel } from "@/lib/catalog/public-models";
import { Showcase } from "@/components/marketing/showcase";
import { UseCases } from "@/components/marketing/usecases";
import { Community, Enterprise, Faq, FeatureGrid, Footer, Models, Trust } from "@/components/marketing/sections";

const NAV = [
  { href: "#models", label: "Models" },
  { href: "#faqs", label: "FAQs" },
  { href: "#enterprise", label: "Enterprise" },
] as const;

export function Landing({
  models,
  loginHref = "/login",
  startHref = "/signup",
}: {
  models: PublicModel[];
  loginHref?: string;
  startHref?: string;
}) {
  const reduce = useReducedMotion();
  const rise = reduce ? false : { opacity: 0, y: 18 };
  const loginClass = buttonVariants({ variant: "outline", size: "sm" });
  return (
    <div className="min-h-dvh bg-white text-ink">
      <motion.header className="sticky top-0 z-50 border-b border-line bg-white" initial={reduce ? false : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.45 }}>
        <div className="mx-auto hidden h-16 max-w-6xl grid-cols-3 items-center px-4 md:grid">
          <Logo />
          <nav className="flex justify-center gap-7 text-sm" aria-label="Page">{NAV.map((item) => <a key={item.href} href={item.href} className="inline-flex h-10 items-center">{item.label}</a>)}</nav>
          <div className="relative z-50 flex justify-end"><Link href={loginHref} className={loginClass}>Login →</Link></div>
        </div>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:hidden">
          <Logo />
          <Link href={loginHref} className={loginClass}>Login →</Link>
        </div>
        <nav className="flex gap-4 overflow-auto px-4 pb-3 text-sm md:hidden" aria-label="Page">{NAV.map((item) => <a key={item.href} href={item.href} className="inline-flex h-10 shrink-0 items-center">{item.label}</a>)}</nav>
      </motion.header>
      <main className="mx-auto max-w-6xl px-4 pb-8">
        <section className="relative mt-4 rounded-[32px] bg-[#E7F6EF] px-5 pb-28 pt-14 text-center sm:px-10 sm:pt-16">
          <motion.p className="inline-flex rounded-full border border-line bg-white px-3 py-1 text-sm text-[#555]" initial={rise} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.45 }}>Open source · Bring your own keys</motion.p>
          <motion.h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl sm:leading-[1.05]" initial={rise} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.08 }}>
            Every AI model and tool.<br />Your keys, one workspace.
          </motion.h1>
          <motion.p className="mx-auto mt-4 max-w-xl text-[#555]" initial={rise} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.16 }}>Chat, images, videos, presentations, and websites. {brand.name} keeps them together and routes each task with {brand.routerName}.</motion.p>
          <motion.div className="relative z-20 mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row" initial={rise} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.24 }}>
            <Link href={startHref} className={buttonVariants({ size: "lg" })}>Start using {brand.name} →</Link>
            <div className="flex items-center">
              <span className="flex -space-x-2" aria-hidden>
                {["#111827", "#10B981", "#F59E0B", "#60A5FA"].map((color) => <span key={color} className="inline-flex h-9 w-9 rounded-full ring-2 ring-white" style={{ background: color }} />)}
              </span>
              <span className="ml-3 text-sm text-[#555]">Open source · your own keys</span>
            </div>
          </motion.div>
        </section>
        <Showcase models={models} />
        <Trust />
        <Models models={models} />
        <UseCases />
        <Community />
        <FeatureGrid />
        <Faq />
        <Enterprise count={models.length} />
        <Footer />
      </main>
    </div>
  );
}
