"use client";

import { useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle, AlertTriangle, Apple, BadgeCheck, BarChart3, BookOpen, Calendar, Check, ClipboardList,
  Columns2, Eye, Flag, Globe, Hand, HandCoins, Kanban, Lightbulb, List, ListChecks, Map, MessagesSquare,
  Package, Route, Scan, Search, Shield, ShieldAlert, Sparkles, SplitSquareHorizontal, TreePine, Unplug,
  User, Users, Workflow, type LucideIcon,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { themeById } from "@/lib/slides/engine/themes";
import type { EngineSlide } from "@/lib/slides/engine/types";

type Frame = { x: number; y: number; w: number; h: number };
type Treatment = { motif: "orb" | "arc" | "grid" | "slash" | "rings" | "waves"; pattern: "dots" | "lines" | "mesh" | "none" };
type RenderSlide = Omit<EngineSlide, "layout"> & {
  layout: string;
  frames?: Record<string, Frame>;
  quote?: string;
  attribution?: string;
  cards?: { title: string; text: string; icon?: string }[];
  comparison?: { left: string; right: string; leftPoints: string[]; rightPoints: string[] };
};

const ICONS: Record<string, LucideIcon> = {
  AlertCircle, AlertTriangle, Apple, BadgeCheck, BarChart3, BookOpen, Calendar, Check, ClipboardList,
  Columns2, Eye, Flag, Globe, Hand, HandCoins, Kanban, Lightbulb, List, ListChecks, Map, MessagesSquare,
  Package, Route, Scan, Search, Shield, ShieldAlert, Sparkles, SplitSquareHorizontal, TreePine, Unplug,
  User, Users, Workflow,
};

export function SlideIcon({ name, size = 28, color }: { name?: string; size?: number; color?: string }) {
  const Icon = ICONS[name || ""] || Sparkles;
  return <Icon size={size} color={color} strokeWidth={1.75} aria-hidden />;
}

const DEFAULTS: Record<string, Frame> = {
  kicker: { x: 6, y: 7, w: 40, h: 5 },
  title: { x: 6, y: 14, w: 78, h: 16 },
  body: { x: 6, y: 34, w: 52, h: 52 },
  visual: { x: 60, y: 28, w: 34, h: 58 },
};

function box(slide: RenderSlide, key: string, fallback: Frame): Frame {
  return slide.frames?.[key] ?? fallback;
}

export function SlideRenderer({
  slide,
  themeId,
  treatment,
  width,
  animate = false,
  editable = false,
  onChange,
  onFrame,
}: {
  slide: RenderSlide;
  themeId?: string;
  treatment?: Treatment;
  width: number;
  animate?: boolean;
  editable?: boolean;
  onChange?: (patch: Partial<RenderSlide>) => void;
  onFrame?: (key: string, frame: Frame) => void;
}) {
  const reduce = useReducedMotion();
  const theme = themeById(themeId);
  const scale = width / 1920;
  const motif = treatment?.motif ?? "arc";
  const pattern = treatment?.pattern ?? "dots";
  const stageRef = useRef<HTMLDivElement>(null);

  function drag(key: string, frame: Frame, event: React.PointerEvent) {
    if (!editable || !onFrame) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...frame };
    const move = (pointer: PointerEvent) => {
      const dx = ((pointer.clientX - startX) / width) * 100;
      const dy = ((pointer.clientY - startY) / (width * 9 / 16)) * 100;
      onFrame(key, { ...origin, x: Math.max(0, Math.min(90, origin.x + dx)), y: Math.max(0, Math.min(90, origin.y + dy)) });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function resize(key: string, frame: Frame, event: React.PointerEvent) {
    if (!editable || !onFrame) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...frame };
    const move = (pointer: PointerEvent) => {
      const dw = ((pointer.clientX - startX) / width) * 100;
      const dh = ((pointer.clientY - startY) / (width * 9 / 16)) * 100;
      onFrame(key, { ...origin, w: Math.max(12, origin.w + dw), h: Math.max(8, origin.h + dh) });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const patternImage = pattern === "dots"
    ? "radial-gradient(rgba(0,0,0,.08) 1.2px, transparent 1.2px)"
    : pattern === "lines"
      ? "repeating-linear-gradient(90deg, transparent, transparent 46px, rgba(0,0,0,.05) 47px)"
      : pattern === "mesh"
        ? "radial-gradient(circle at 20% 20%, transparent 0, transparent 40%), linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px)"
        : "none";

  const titleFrame = box(slide, "title", slide.layout === "title" ? { x: 7, y: 30, w: 50, h: 34 } : slide.layout === "section" || slide.layout === "close" ? { x: 8, y: 34, w: 78, h: 22 } : DEFAULTS.title);
  const bodyFrame = box(slide, "body", slide.layout === "fullbleed" ? { x: 8, y: 62, w: 50, h: 28 } : DEFAULTS.body);

  return (
    <div style={{ width, height: width * 9 / 16, position: "relative" }}>
      <div
        ref={stageRef}
        style={{
          width: 1920,
          height: 1080,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          background: theme.bg,
          color: theme.ink,
          fontFamily: theme.body,
          position: "absolute",
          overflow: "hidden",
          backgroundImage: pattern === "none" ? undefined : patternImage,
          backgroundSize: pattern === "dots" ? "22px 22px" : undefined,
        }}
      >
        <Motif motif={motif} color={theme.glow} />
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 18, background: theme.accent }} />
        <Region frame={box(slide, "kicker", DEFAULTS.kicker)} editable={editable} onDrag={(event) => drag("kicker", box(slide, "kicker", DEFAULTS.kicker), event)} onResize={(event) => resize("kicker", box(slide, "kicker", DEFAULTS.kicker), event)}>
          <div style={{ letterSpacing: "0.16em", textTransform: "uppercase", fontSize: 22, color: theme.accent, fontWeight: 700 }}>{slide.kicker}</div>
        </Region>
        <Region frame={titleFrame} editable={editable} onDrag={(event) => drag("title", titleFrame, event)} onResize={(event) => resize("title", titleFrame, event)}>
          <div
            style={{ fontFamily: theme.font, fontSize: slide.layout === "title" ? 84 : 60, lineHeight: 1.05, fontWeight: 650 }}
            contentEditable={editable}
            suppressContentEditableWarning
            onBlur={(event) => onChange?.({ title: event.currentTarget.textContent || slide.title })}
          >
            {slide.title}
          </div>
        </Region>
        {slide.layout !== "title" && slide.layout !== "section" ? (
          <Region frame={bodyFrame} editable={editable} onDrag={(event) => drag("body", bodyFrame, event)} onResize={(event) => resize("body", bodyFrame, event)}>
            <Body slide={slide} accent={theme.accent} muted={theme.muted} card={theme.card} animate={animate && !reduce} editable={editable} onChange={onChange} />
          </Region>
        ) : null}
        {slide.layout === "title" || slide.layout === "split" || slide.layout === "fullbleed" ? (
          <Region frame={box(slide, "visual", slide.layout === "fullbleed" ? { x: 48, y: 0, w: 52, h: 100 } : slide.layout === "title" ? { x: 62, y: 18, w: 32, h: 64 } : DEFAULTS.visual)} editable={editable} onDrag={(event) => drag("visual", box(slide, "visual", DEFAULTS.visual), event)} onResize={(event) => resize("visual", box(slide, "visual", DEFAULTS.visual), event)}>
            {slide.image ? (
              <figure style={{ margin: 0, height: "100%", borderRadius: slide.layout === "fullbleed" ? 0 : 28, overflow: "hidden", background: theme.card }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={slide.image.url} alt={slide.image.alt} style={{ width: "100%", height: "86%", objectFit: "cover" }} />
                <figcaption style={{ fontSize: 16, color: theme.muted, padding: "8px 12px" }}>{slide.image.credit}</figcaption>
              </figure>
            ) : <SlideIcon name={slide.icon} size={72} color={theme.accent} />}
          </Region>
        ) : null}
        {slide.layout === "chart" || slide.layout === "kpi" || slide.layout === "timeline" || slide.layout === "process" || slide.layout === "table" || slide.layout === "cards" || slide.layout === "comparison" || slide.layout === "quote" ? (
          <Region frame={box(slide, "visual", { x: 56, y: 22, w: 38, h: 68 })} editable={editable} onDrag={(event) => drag("visual", box(slide, "visual", DEFAULTS.visual), event)} onResize={(event) => resize("visual", box(slide, "visual", DEFAULTS.visual), event)}>
            <Visual slide={slide} accent={theme.accent} card={theme.card} ink={theme.ink} muted={theme.muted} />
          </Region>
        ) : null}
      </div>
    </div>
  );
}

function Region({ frame, children, editable, onDrag, onResize }: { frame: Frame; children: React.ReactNode; editable?: boolean; onDrag: (event: React.PointerEvent) => void; onResize: (event: React.PointerEvent) => void }) {
  return (
    <div style={{ position: "absolute", left: `${frame.x}%`, top: `${frame.y}%`, width: `${frame.w}%`, height: `${frame.h}%` }} onPointerDown={editable ? onDrag : undefined}>
      {children}
      {editable ? <button type="button" aria-label="Resize region" onPointerDown={onResize} style={{ position: "absolute", right: 0, bottom: 0, width: 18, height: 18, borderRadius: 4, background: "rgba(0,0,0,.25)", border: 0, cursor: "nwse-resize" }} /> : null}
    </div>
  );
}

function Motif({ motif, color }: { motif: Treatment["motif"]; color: string }) {
  const common = { position: "absolute" as const, pointerEvents: "none" as const, opacity: 0.9 };
  if (motif === "orb") return <div style={{ ...common, right: -80, top: -80, width: 420, height: 420, borderRadius: "50%", background: color }} />;
  if (motif === "arc") return <div style={{ ...common, right: -160, bottom: -200, width: 640, height: 640, borderRadius: "50%", border: `48px solid ${color}` }} />;
  if (motif === "rings") return <div style={{ ...common, right: 80, top: 80, width: 280, height: 280, borderRadius: "50%", boxShadow: `0 0 0 18px ${color}, 0 0 0 48px transparent, 0 0 0 70px ${color}` }} />;
  if (motif === "waves") return <div style={{ ...common, left: 0, right: 0, bottom: 0, height: 140, background: `linear-gradient(180deg, transparent, ${color})` }} />;
  if (motif === "slash") return <div style={{ ...common, right: 120, top: -40, width: 180, height: 1200, background: color, transform: "rotate(18deg)" }} />;
  return <div style={{ ...common, right: 70, top: 70, width: 220, height: 220, background: color, clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" }} />;
}

function Body({ slide, accent, muted, card, animate, editable, onChange }: { slide: RenderSlide; accent: string; muted: string; card: string; animate?: boolean; editable?: boolean; onChange?: (patch: Partial<RenderSlide>) => void }) {
  const items = slide.bullets.slice(0, 6);
  return (
    <motion.ul initial={animate ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ staggerChildren: 0.05 }} style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 18 }}>
      {items.map((bullet, index) => (
        <li key={`${bullet}-${index}`} style={{ display: "grid", gridTemplateColumns: "36px 1fr", gap: 14, alignItems: "start", fontSize: 30, lineHeight: 1.25 }}>
          <SlideIcon name={slide.icons?.[index] || slide.icon} size={28} color={accent} />
          <span
            contentEditable={editable}
            suppressContentEditableWarning
            onBlur={(event) => {
              const next = [...slide.bullets];
              next[index] = event.currentTarget.textContent || bullet;
              onChange?.({ bullets: next });
            }}
          >
            {bullet}
          </span>
        </li>
      ))}
      {!items.length ? <li style={{ color: muted, background: card }}>Add a point.</li> : null}
    </motion.ul>
  );
}

function Visual({ slide, accent, card, ink, muted }: { slide: RenderSlide; accent: string; card: string; ink: string; muted: string }) {
  if (slide.layout === "chart" && slide.chart) {
    const data = slide.chart.labels.map((label, index) => ({ label, value: slide.chart?.values[index] ?? 0 }));
    return (
      <div style={{ background: card, borderRadius: 28, padding: 24, height: "100%", color: ink }}>
        <p style={{ margin: 0, fontSize: 18, color: muted }}>{slide.chart.placeholder ? "[placeholder] — not a measured statistic" : slide.chart.series}</p>
        <div style={{ height: "82%" }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,.08)" />
              <XAxis dataKey="label" tick={{ fill: ink, fontSize: 14 }} />
              <YAxis hide />
              <Tooltip />
              <Bar dataKey="value" fill={accent} radius={8} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }
  if (slide.layout === "kpi" && slide.kpis) {
    return (
      <div style={{ display: "grid", gap: 16, height: "100%" }}>
        {slide.kpis.slice(0, 3).map((kpi) => (
          <div key={kpi.label} style={{ background: card, borderRadius: 24, padding: "22px 24px" }}>
            <div style={{ fontSize: 18, color: muted }}>{kpi.label}</div>
            <div style={{ fontSize: 48, fontWeight: 700, color: accent }}>{kpi.value}</div>
            <div style={{ fontSize: 18 }}>{kpi.note}</div>
          </div>
        ))}
      </div>
    );
  }
  if ((slide.layout === "timeline" || slide.layout === "process") && slide.steps) {
    return (
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 14 }}>
        {slide.steps.map((step, index) => (
          <li key={step.label} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 12, background: card, borderRadius: 20, padding: 16 }}>
            <strong style={{ color: accent }}>{index + 1}</strong>
            <span><b>{step.label}.</b> {step.text}</span>
          </li>
        ))}
      </ol>
    );
  }
  if (slide.layout === "table" && slide.table) {
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", background: card, borderRadius: 20, overflow: "hidden", fontSize: 22 }}>
        <thead><tr>{slide.table.headers.map((header) => <th key={header} style={{ textAlign: "left", padding: 14, color: accent }}>{header}</th>)}</tr></thead>
        <tbody>{slide.table.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} style={{ padding: 14, borderTop: "1px solid rgba(0,0,0,.06)" }}>{cell}</td>)}</tr>)}</tbody>
      </table>
    );
  }
  if (slide.layout === "cards" && slide.cards) {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {slide.cards.slice(0, 4).map((item) => (
          <div key={item.title} style={{ background: card, borderRadius: 22, padding: 18 }}>
            <SlideIcon name={item.icon} color={accent} />
            <div style={{ fontWeight: 700, marginTop: 8 }}>{item.title}</div>
            <div style={{ fontSize: 20 }}>{item.text}</div>
          </div>
        ))}
      </div>
    );
  }
  if (slide.layout === "comparison" && slide.comparison) {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, height: "100%" }}>
        {[slide.comparison.left, slide.comparison.right].map((label, index) => (
          <div key={label} style={{ background: card, borderRadius: 22, padding: 18 }}>
            <div style={{ color: accent, fontWeight: 700 }}>{label}</div>
            <ul>{(index === 0 ? slide.comparison?.leftPoints : slide.comparison?.rightPoints)?.map((point) => <li key={point}>{point}</li>)}</ul>
          </div>
        ))}
      </div>
    );
  }
  if (slide.layout === "quote") {
    return (
      <blockquote style={{ margin: 0, background: card, borderRadius: 28, padding: 28, fontFamily: "Georgia, serif", fontSize: 36, lineHeight: 1.25 }}>
        “{slide.quote}”
        <footer style={{ marginTop: 16, fontFamily: "Inter, sans-serif", fontSize: 18, color: muted }}>{slide.attribution}</footer>
      </blockquote>
    );
  }
  return <SlideIcon name={slide.icon} size={64} color={accent} />;
}
