"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, Briefcase, CheckCircle2, Compass, Globe, Handshake, Leaf, Lightbulb, Maximize2,
  Map, Mountain, Move, Rocket, Search, ShieldCheck, Sparkles, Sprout, Target, TrendingUp, Users,
  type LucideIcon,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { themeById, type EngineThemeId } from "@/lib/slides/engine/themes";
import { snapToGuide } from "@/lib/slides/motion";
import type { DeckDesign, DeckMediaItem, EngineSlide, SlideTextStyle } from "@/lib/slides/engine/types";

const ICONS: Record<string, LucideIcon> = {
  ArrowRight, Briefcase, CheckCircle2, Compass, Globe, Handshake, Leaf, Lightbulb,
  Map, Mountain, Rocket, Search, ShieldCheck, Sparkles, Sprout, Target, TrendingUp, Users,
};

function SlideText({
  id,
  text,
  slide,
  theme,
  fontSize,
  color,
  className = "",
  editable = false,
  selected = false,
  editing = false,
  scale = 1,
  onSelect,
  onEditingChange,
  onTextChange,
  onStyleChange,
  onGuide,
}: {
  id: string;
  text: string;
  slide: EngineSlide;
  theme: ReturnType<typeof themeById>;
  fontSize: number;
  color: string;
  className?: string;
  editable?: boolean;
  selected?: boolean;
  editing?: boolean;
  scale?: number;
  onSelect?: (id: string) => void;
  onEditingChange?: (id: string | null) => void;
  onTextChange?: (id: string, text: string) => void;
  onStyleChange?: (id: string, patch: Partial<SlideTextStyle>) => void;
  onGuide?: (visible: boolean) => void;
}) {
  const drag = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);
  const saved = slide.textStyles?.[id] ?? {};
  const fontFamily = saved.fontFamily === "serif"
    ? "Georgia, serif"
    : saved.fontFamily === "mono"
      ? "ui-monospace, monospace"
      : saved.fontFamily === "sans"
        ? "Inter, ui-sans-serif, sans-serif"
        : saved.fontFamily === "theme" && theme.font
          ? theme.font
          : undefined;
  return (
    <span
      data-slide-text={id}
      contentEditable={editable && editing}
      suppressContentEditableWarning
      spellCheck={editable && editing}
      onPointerDown={(event) => {
        if (!editable) return;
        event.stopPropagation();
        onSelect?.(id);
        if (editing) return;
        drag.current = {
          clientX: event.clientX,
          clientY: event.clientY,
          x: saved.x ?? 0,
          y: saved.y ?? 0,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!drag.current || !editable || !scale) return;
        const rawX = drag.current.x + (event.clientX - drag.current.clientX) / scale;
        const rawY = drag.current.y + (event.clientY - drag.current.clientY) / scale;
        const snappedX = snapToGuide(rawX, [0]);
        const snappedY = snapToGuide(rawY, [0]);
        const guided = snappedX.guide !== null || snappedY.guide !== null;
        onGuide?.(guided);
        onStyleChange?.(id, {
          x: Math.max(-900, Math.min(900, snappedX.value)),
          y: Math.max(-450, Math.min(450, snappedY.value)),
        });
      }}
      onPointerUp={() => { drag.current = null; onGuide?.(false); }}
      onPointerCancel={() => { drag.current = null; onGuide?.(false); }}
      onDoubleClick={(event) => {
        if (!editable) return;
        event.stopPropagation();
        onSelect?.(id);
        onEditingChange?.(id);
      }}
      onBlur={(event) => {
        if (!editing) return;
        onTextChange?.(id, (event.currentTarget.textContent ?? "").slice(0, id === "title" ? 75 : 120));
        onEditingChange?.(null);
      }}
      className={`${className} ${editable ? "touch-none" : ""} ${selected && editable ? "outline outline-2 outline-dashed outline-blue-500 outline-offset-2" : ""} ${editable && !editing ? "cursor-move" : ""} ${editable && editing ? "cursor-text" : ""}`}
      style={{
        display: "inline-block",
        width: "100%",
        transform: saved.x || saved.y ? `translate(${saved.x ?? 0}px, ${saved.y ?? 0}px)` : undefined,
        fontSize: saved.fontSize ?? fontSize,
        fontFamily,
        color: saved.color ?? color,
        fontWeight: saved.bold === undefined ? undefined : saved.bold ? 700 : 400,
        fontStyle: saved.italic ? "italic" : undefined,
        textAlign: saved.align,
      }}
      onFocus={() => { if (editable) onSelect?.(id); }}
    >
      {text}
      {selected && editable ? <button type="button" aria-label="Resize text" className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm bg-ink" onPointerDown={(event) => {
        event.stopPropagation();
        const start = event.clientX;
        const startSize = saved.fontSize ?? fontSize;
        const move = (pointer: globalThis.PointerEvent) => onStyleChange?.(id, { fontSize: Math.max(12, Math.min(120, startSize + (pointer.clientX - start) / 4)) });
        const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }} /> : null}
    </span>
  );
}

function SlideMedia({
  media,
  selected,
  editable,
  scale,
  onSelect,
  onChange,
}: {
  media: DeckMediaItem;
  selected: boolean;
  editable: boolean;
  scale: number;
  onSelect?: (id: string) => void;
  onChange?: (id: string, patch: Partial<DeckMediaItem>) => void;
}) {
  const drag = useRef<{
    mode: "move" | "resize";
    clientX: number;
    clientY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  function beginPointer(event: PointerEvent<HTMLElement>, mode: "move" | "resize") {
    if (!editable) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect?.(media.id);
    drag.current = {
      mode,
      clientX: event.clientX,
      clientY: event.clientY,
      x: media.x,
      y: media.y,
      width: media.width,
      height: media.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  return (
    <div
      role="group"
      aria-label={`${media.kind === "image" ? "Photo" : "Video"}: ${media.name}`}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("button")) return;
        if (media.kind === "video" && event.target instanceof HTMLVideoElement) {
          if (editable) onSelect?.(media.id);
          return;
        }
        beginPointer(event, "move");
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || !scale) return;
        const dx = (event.clientX - start.clientX) / scale;
        const dy = (event.clientY - start.clientY) / scale;
        if (start.mode === "move") {
          onChange?.(media.id, {
            x: Math.max(0, Math.min(1920 - start.width, start.x + dx)),
            y: Math.max(0, Math.min(1080 - start.height, start.y + dy)),
          });
        } else {
          onChange?.(media.id, {
            width: Math.max(80, Math.min(1920 - start.x, start.width + dx)),
            height: Math.max(80, Math.min(1080 - start.y, start.height + dy)),
          });
        }
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      className={`absolute overflow-hidden ${editable ? "touch-none" : "pointer-events-none"} ${selected && editable ? "z-20 ring-4 ring-blue-500" : ""}`}
      style={{ left: media.x, top: media.y, width: media.width, height: media.height, pointerEvents: editable ? "auto" : "none" }}
    >
      {media.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/media/${media.id}?inline=1`} alt={media.name} draggable={false} className="h-full w-full select-none object-contain" />
      ) : (
        <video
          src={`/api/media/${media.id}?inline=1`}
          aria-label={media.name}
          controls={editable}
          preload={editable ? "metadata" : "none"}
          className="h-full w-full bg-black object-contain"
        />
      )}
      {selected && editable ? (
        <>
          <button
            type="button"
            aria-label="Move media"
            onPointerDown={(event) => beginPointer(event, "move")}
            className="absolute left-2 top-2 z-10 rounded-lg bg-black/75 p-2 text-white cursor-move"
          >
            <Move className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Resize media"
            onPointerDown={(event) => beginPointer(event, "resize")}
            className="absolute bottom-1 right-1 z-10 rounded-md bg-black/75 p-1.5 text-white cursor-nwse-resize"
          >
            <Maximize2 className="h-4 w-4" aria-hidden />
          </button>
        </>
      ) : null}
    </div>
  );
}

function VisualPanel({ slide, theme, textElement }: {
  slide: EngineSlide;
  theme: ReturnType<typeof themeById>;
  textElement: (id: string, text: string, fontSize: number, color: string, className?: string) => ReactNode;
}) {
  const cardStyle = { background: theme.card, borderColor: `${theme.ink}18`, color: theme.ink };
  if (["comparison", "process", "funnel", "matrix", "quote", "team", "roadmap", "big-number"].includes(slide.layout)) {
    return (
      <div className="flex h-full flex-col justify-center gap-4 rounded-[36px] border p-8" style={cardStyle}>
        <p className="text-sm uppercase tracking-wide" style={{ color: theme.accent }}>{slide.layout}</p>
        {slide.kpis?.map((kpi) => <p key={kpi.label} className="text-4xl font-semibold" style={{ color: theme.ink }}>{kpi.value} <span className="text-xl" style={{ color: theme.muted }}>{kpi.label}</span></p>)}
        {slide.steps?.map((step) => <p key={step.label} className="text-2xl" style={{ color: theme.ink }}>{step.label}. {step.text}</p>)}
        {slide.table ? <p className="text-2xl" style={{ color: theme.ink }}>{slide.table.headers.join(" · ")}</p> : null}
        {slide.layout === "quote" ? <p className="text-4xl" style={{ fontFamily: theme.font, color: theme.ink }}>{slide.bullets[0]}</p> : null}
        {slide.chart?.source ? <p className="text-lg" style={{ color: theme.muted }}>Source: {slide.chart.source}</p> : null}
      </div>
    );
  }
  if (slide.image) {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded-[36px] border p-6" style={cardStyle}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={slide.image.url} alt={slide.image.alt} className="min-h-0 flex-1 object-contain" />
        <p className="mt-4 text-xl" style={{ color: theme.muted }}>{textElement("image-credit", slide.image.credit, 20, theme.muted)}</p>
      </div>
    );
  }
  if (slide.layout === "chart" && slide.chart) {
    const rows = slide.chart.labels.map((label, index) => ({ label, value: slide.chart?.values[index] ?? 0 }));
    return (
      <div className="flex h-full flex-col rounded-[36px] border p-8" style={cardStyle}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <p className="text-2xl font-semibold">{textElement("chart-series", slide.chart.series, 24, theme.ink)}</p>
          {slide.chart.placeholder ? <span className="rounded-full px-4 py-2 text-lg font-semibold" style={{ background: `${theme.accent}18`, color: theme.accent }}>[placeholder]</span> : null}
        </div>
        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            {slide.chart.style === "line" ? (
              <LineChart data={rows} margin={{ top: 16, right: 24, left: 8, bottom: 8 }}>
                <CartesianGrid stroke={`${theme.ink}18`} vertical={false} />
                <XAxis dataKey="label" tick={false} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: theme.muted, fontSize: 18 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: theme.card, border: `1px solid ${theme.ink}22`, borderRadius: 16, color: theme.ink }} />
                <Line dataKey="value" stroke={theme.accent} strokeWidth={4} dot={{ r: 6, fill: theme.accent }} />
              </LineChart>
            ) : (
              <BarChart data={rows} margin={{ top: 16, right: 24, left: 8, bottom: 8 }}>
                <CartesianGrid stroke={`${theme.ink}18`} vertical={false} />
                <XAxis dataKey="label" tick={false} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: theme.muted, fontSize: 18 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: theme.card, border: `1px solid ${theme.ink}22`, borderRadius: 16, color: theme.ink }} />
                <Bar dataKey="value" fill={theme.accent} radius={slide.chart.style === "dots" ? [999, 999, 999, 999] : [16, 16, 0, 0]} maxBarSize={slide.chart.style === "dots" ? 36 : 104} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
        <div className="grid gap-2 text-center" style={{ gridTemplateColumns: `repeat(${slide.chart.labels.length}, minmax(0, 1fr))` }}>
          {slide.chart.labels.map((label, index) => (
            <span key={`${label}-${index}`} className="text-lg" style={{ color: theme.muted }}>
              {textElement(`chart-label-${index}`, label, 18, theme.muted)}
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (slide.layout === "kpi" && slide.kpis?.length) {
    return (
      <div className="grid h-full grid-cols-3 gap-5">
        {slide.kpis.map((kpi, index) => (
          <article key={kpi.label} className="flex flex-col justify-center rounded-[32px] border p-7 text-center" style={cardStyle}>
            <p className="text-xl font-medium" style={{ color: theme.muted }}>{textElement(`kpi-${index}-label`, kpi.label, 20, theme.muted)}</p>
            <p className="mt-2 text-5xl font-semibold tracking-tight" style={{ color: theme.accent }}>{textElement(`kpi-${index}-value`, kpi.value, 48, theme.accent)}</p>
            <p className="mt-2 text-lg" style={{ color: theme.muted }}>{textElement(`kpi-${index}-note`, kpi.note, 18, theme.muted)}</p>
          </article>
        ))}
      </div>
    );
  }
  if (slide.layout === "timeline" && slide.steps?.length) {
    return (
      <div className="grid h-full grid-cols-3 gap-5">
        {slide.steps.map((step, index) => (
          <article key={`${step.label}-${index}`} className="flex flex-col justify-center rounded-[32px] border p-8" style={cardStyle}>
            <span className="mb-6 flex h-16 w-16 items-center justify-center rounded-full text-2xl font-semibold" style={{ background: `${theme.accent}18`, color: theme.accent }}>{String(index + 1).padStart(2, "0")}</span>
            <p className="text-2xl font-semibold">{textElement(`step-${index}-label`, step.label, 24, theme.ink)}</p>
            <p className="mt-3 text-xl leading-relaxed" style={{ color: theme.muted }}>{textElement(`step-${index}-text`, step.text, 20, theme.muted)}</p>
          </article>
        ))}
      </div>
    );
  }
  if (slide.layout === "table" && slide.table) {
    return (
      <div className="flex h-full items-center rounded-[36px] border p-8" style={cardStyle}>
        <table className="w-full border-collapse text-left text-xl">
          <thead><tr>{slide.table.headers.map((header, index) => <th key={index} className="border-b px-4 py-5 font-semibold" style={{ borderColor: `${theme.ink}22`, color: theme.accent }}>{textElement(`table-header-${index}`, header, 20, theme.accent)}</th>)}</tr></thead>
          <tbody>{slide.table.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} className="border-b px-4 py-5" style={{ borderColor: `${theme.ink}16`, color: theme.muted }}>{textElement(`table-cell-${index}-${cellIndex}`, cell, 20, theme.muted)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  const names = slide.icons?.length ? slide.icons : [slide.icon, "Target", "ArrowRight"];
  if (slide.layout === "bullets") {
    const FeatureIcon = ICONS[names[0]] ?? Sparkles;
    return (
      <div className="relative flex h-full items-center justify-center overflow-hidden rounded-[36px] border" style={cardStyle}>
        <span className="absolute h-[440px] w-[440px] rounded-full border" style={{ borderColor: `${theme.accent}24` }} />
        <span className="absolute h-[320px] w-[320px] rounded-full border" style={{ borderColor: `${theme.accent}38` }} />
        <FeatureIcon className="h-48 w-48" strokeWidth={1.2} style={{ color: theme.accent }} aria-hidden />
      </div>
    );
  }
  if (slide.layout === "split") {
    return (
      <div className="grid h-full grid-cols-2 gap-5">
        {names.slice(0, 2).map((name, index) => {
          const FeatureIcon = ICONS[name] ?? Sparkles;
          return (
            <div key={`${name}-${index}`} className="flex items-center justify-center rounded-[32px]" style={{ background: index ? `${theme.glow}55` : `${theme.accent}14`, color: theme.accent }}>
              <FeatureIcon className="h-32 w-32" strokeWidth={1.3} aria-hidden />
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div className="grid h-full grid-cols-2 gap-6 rounded-[36px] border p-8" style={cardStyle}>
      {names.slice(0, 4).map((name, index) => {
        const Icon = ICONS[name] ?? Sparkles;
        return (
          <div key={`${name}-${index}`} className="flex items-center justify-center rounded-[28px]" style={{ background: index % 2 ? `${theme.glow}44` : `${theme.accent}12`, color: theme.accent }}>
            <Icon className="h-24 w-24" strokeWidth={1.6} aria-hidden />
          </div>
        );
      })}
    </div>
  );
}

function backdropForTheme(theme: ReturnType<typeof themeById>) {
  if (theme.texture === "paper") {
    return { backgroundImage: `linear-gradient(${theme.ink}08 1px, transparent 1px), radial-gradient(circle at 90% 8%, ${theme.glow}66, transparent 34%)`, backgroundSize: "100% 42px, auto" };
  }
  if (theme.texture === "grid") {
    return { backgroundImage: `linear-gradient(${theme.ink}12 1px, transparent 1px), linear-gradient(90deg, ${theme.ink}12 1px, transparent 1px)`, backgroundSize: "48px 48px" };
  }
  if (theme.texture === "waves") {
    return { backgroundImage: `radial-gradient(ellipse at 86% 18%, ${theme.glow}88, transparent 36%), linear-gradient(165deg, transparent 70%, ${theme.accent}10 70.2%, transparent 71%)`, backgroundSize: "auto, auto" };
  }
  if (theme.texture === "bloom") {
    return { backgroundImage: `radial-gradient(circle at 86% 14%, ${theme.glow}88, transparent 28%), radial-gradient(circle at 8% 92%, ${theme.accent}12, transparent 32%)`, backgroundSize: "auto" };
  }
  if (theme.texture === "diagonal") {
    return { backgroundImage: `repeating-linear-gradient(135deg, ${theme.accent}08 0, ${theme.accent}08 1px, transparent 1px, transparent 26px), radial-gradient(circle at 92% 10%, ${theme.glow}66, transparent 32%)`, backgroundSize: "auto" };
  }
  if (theme.texture === "ruled") {
    return { backgroundImage: `linear-gradient(${theme.ink}10 1px, transparent 1px)`, backgroundSize: "100% 54px" };
  }
  if (theme.texture === "organic") {
    return { backgroundImage: `radial-gradient(ellipse at 92% 8%, ${theme.glow}88, transparent 32%), radial-gradient(ellipse at 5% 90%, ${theme.accent}12, transparent 38%)`, backgroundSize: "auto" };
  }
  if (theme.texture === "clean") {
    return { backgroundImage: `radial-gradient(ellipse at 50% 0%, ${theme.glow}55, transparent 38%)`, backgroundSize: "auto" };
  }
  return { backgroundImage: "none", backgroundSize: "auto" };
}

export function SlideRenderer({
  slide,
  themeId,
  animated = true,
  className = "",
  design,
  editable = false,
  selectedTextId = null,
  editingTextId = null,
  onTextSelect,
  onEditingTextChange,
  onTextChange,
  onTextStyleChange,
  selectedMediaId = null,
  onMediaSelect,
  onMediaChange,
}: {
  slide: EngineSlide;
  themeId: string | EngineThemeId;
  animated?: boolean;
  className?: string;
  design?: DeckDesign;
  editable?: boolean;
  selectedTextId?: string | null;
  editingTextId?: string | null;
  onTextSelect?: (id: string) => void;
  onEditingTextChange?: (id: string | null) => void;
  onTextChange?: (id: string, text: string) => void;
  onTextStyleChange?: (id: string, patch: Partial<SlideTextStyle>) => void;
  selectedMediaId?: string | null;
  onMediaSelect?: (id: string) => void;
  onMediaChange?: (id: string, patch: Partial<DeckMediaItem>) => void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  const [guides, setGuides] = useState(false);
  const baseTheme = themeById(themeId);
  const theme = (design
    ? { ...baseTheme, font: design.fontDisplay, body: design.fontBody, accent: design.accent, bg: design.bg, ink: design.ink, muted: design.muted, card: design.card, glow: design.glow }
    : baseTheme) as typeof baseTheme;
  const Icon = ICONS[slide.icon] ?? Sparkles;
  const isDataLayout = slide.layout === "chart" || slide.layout === "kpi" || slide.layout === "timeline" || slide.layout === "table";

  useEffect(() => {
    const node = wrapper.current;
    if (!node) return;
    const resize = () => setScale(node.clientWidth / 1920);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const titleStyle = { color: theme.ink, fontFamily: theme.font, fontSize: 92, lineHeight: 1.04, letterSpacing: "-0.045em" };
  const textElement = (id: string, text: string, fontSize: number, color: string, className = "") => (
    <SlideText
      id={id}
      text={text}
      slide={slide}
      theme={theme}
      fontSize={fontSize}
      color={color}
      className={className}
      editable={editable}
      selected={selectedTextId === id}
      editing={editingTextId === id}
      scale={scale}
      onSelect={onTextSelect}
      onEditingChange={onEditingTextChange}
      onTextChange={onTextChange}
      onStyleChange={onTextStyleChange}
      onGuide={setGuides}
    />
  );
  const bullets = (
    <ul className="mt-10 space-y-5">
      {slide.bullets.slice(0, 5).map((bullet, index) => {
        const EmphasisIcon = slide.icons?.[index] ? ICONS[slide.icons[index]] ?? CheckCircle2 : CheckCircle2;
        const emphasized = slide.emphasis?.includes(index);
        return (
          <li key={`${index}-${bullet}`} className="flex items-start gap-5 text-[30px] leading-snug" style={{ color: emphasized ? theme.ink : theme.muted, fontWeight: emphasized ? 650 : 400 }}>
            <EmphasisIcon className="mt-1 h-8 w-8 shrink-0" style={{ color: theme.accent }} aria-hidden />
            <span>{textElement(`bullet-${index}`, bullet, 30, emphasized ? theme.ink : theme.muted)}</span>
          </li>
        );
      })}
    </ul>
  );
  const stageBackground = {
    backgroundColor: slide.layout === "close" ? theme.accent : theme.bg,
    ...(slide.layout === "close" ? { backgroundImage: "none" } : backdropForTheme(theme)),
    color: theme.ink,
    fontFamily: theme.body,
  };

  return (
    <div ref={wrapper} className={`relative w-full overflow-hidden ${className}`} style={{ aspectRatio: "16 / 9" }}>
      {guides ? <><div className="pointer-events-none absolute left-1/2 top-0 z-10 h-full w-px bg-emerald" /><div className="pointer-events-none absolute left-0 top-1/2 z-10 h-px w-full bg-emerald" /></> : null}
      <div className="absolute left-0 top-0 h-[1080px] w-[1920px] origin-top-left overflow-hidden" style={{ ...stageBackground, transform: `scale(${scale})` }}>
        <div className="absolute inset-0 p-[112px]">
          <motion.div
            initial={animated ? "hidden" : false}
            animate="visible"
            variants={{ visible: { transition: { staggerChildren: 0.09 } } }}
            className="h-full"
          >
            <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.35 } } }} className="mb-8 flex items-center gap-4">
              <span className="h-2 w-14 rounded-full" style={{ background: slide.layout === "close" ? theme.card : theme.accent }} />
              <p className="text-[22px] font-semibold uppercase tracking-[0.18em]" style={{ color: slide.layout === "close" ? theme.card : theme.muted }}>{textElement("kicker", slide.kicker, 22, slide.layout === "close" ? theme.card : theme.muted)}</p>
            </motion.div>
            <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: { duration: 0.42 } } }}>
              {slide.layout === "close" ? (
                <div className="flex h-[800px] items-center justify-center">
                  <div className="max-w-[1320px] text-center" style={{ color: theme.card }}>
                    <Icon className="mx-auto mb-10 h-24 w-24" strokeWidth={1.3} aria-hidden />
                    <h1 className="font-semibold" style={{ ...titleStyle, color: theme.card, fontSize: 112 }}>{textElement("title", slide.title, 112, theme.card)}</h1>
                    <p className="mx-auto mt-10 max-w-[1040px] text-[36px] leading-relaxed" style={{ color: theme.card }}>{textElement("bullet-0", slide.bullets[0], 36, theme.card)}</p>
                  </div>
                </div>
              ) : slide.layout === "section" ? (
                <div className="grid h-[800px] grid-cols-[.8fr_1.2fr] items-center gap-14">
                  <div className="text-center">
                    <Icon className="mx-auto h-56 w-56" strokeWidth={1.1} style={{ color: theme.accent }} aria-hidden />
                  </div>
                  <div>
                    <p className="mb-6 text-[24px] font-semibold uppercase tracking-[0.22em]" style={{ color: theme.accent }}>Section</p>
                    <h1 className="font-semibold" style={{ ...titleStyle, fontSize: 104 }}>{textElement("title", slide.title, 104, theme.ink)}</h1>
                    <p className="mt-8 max-w-[900px] text-[34px] leading-relaxed" style={{ color: theme.muted }}>{textElement("bullet-0", slide.bullets[0], 34, theme.muted)}</p>
                  </div>
                </div>
              ) : slide.layout === "title" ? (
                <div className="grid h-[800px] grid-cols-[1.15fr_.85fr] items-center gap-16">
                  <div className="min-w-0">
                    <p className="mb-6 text-[24px] font-semibold uppercase tracking-[0.22em]" style={{ color: theme.accent }}>Presentation</p>
                    <h1 className="max-w-[980px] font-semibold" style={{ ...titleStyle, fontSize: 112 }}>{textElement("title", slide.title, 112, theme.ink)}</h1>
                    <p className="mt-8 max-w-[820px] text-[32px] leading-relaxed" style={{ color: theme.muted }}>{textElement("bullet-0", slide.bullets[0], 32, theme.muted)}</p>
                  </div>
                  <div className="h-[600px] min-w-0"><VisualPanel slide={slide} theme={theme} textElement={textElement} /></div>
                </div>
              ) : isDataLayout ? (
                <div className="flex h-[800px] flex-col">
                  <div className="flex items-end justify-between gap-12">
                    <h1 className="max-w-[980px] font-semibold" style={{ ...titleStyle, fontSize: 70 }}>{textElement("title", slide.title, 70, theme.ink)}</h1>
                    <p className="max-w-[700px] text-[25px] leading-relaxed" style={{ color: theme.muted }}>{textElement("bullet-0", slide.bullets[0], 25, theme.muted)}</p>
                  </div>
                  <div className="mt-8 min-h-0 flex-1"><VisualPanel slide={slide} theme={theme} textElement={textElement} /></div>
                  <div className="mt-5 grid grid-cols-2 gap-8">
                    {slide.bullets.slice(1, 3).map((bullet, index) => <p key={index} className="text-[21px] leading-relaxed" style={{ color: theme.muted }}>{textElement(`bullet-${index + 1}`, bullet, 21, theme.muted)}</p>)}
                  </div>
                </div>
              ) : slide.layout === "split" ? (
                <div className="flex h-[800px] flex-col">
                  <h1 className="max-w-[1260px] font-semibold" style={{ ...titleStyle, fontSize: 78 }}>{textElement("title", slide.title, 78, theme.ink)}</h1>
                  <div className="mt-10 grid min-h-0 flex-1 grid-cols-2 gap-10">
                    {slide.bullets.slice(0, 2).map((bullet, index) => {
                      const FeatureIcon = ICONS[slide.icons?.[index] ?? slide.icon] ?? Sparkles;
                      return (
                        <article key={bullet} className="flex flex-col justify-center rounded-[38px] border p-12" style={{ background: theme.card, borderColor: `${theme.ink}18` }}>
                          <FeatureIcon className="mb-8 h-20 w-20" style={{ color: theme.accent }} aria-hidden />
                          <p className="text-[32px] leading-relaxed" style={{ color: theme.ink }}>{textElement(`bullet-${index}`, bullet, 32, theme.ink)}</p>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid h-[800px] grid-cols-[.94fr_1.06fr] gap-14">
                  <div className="min-w-0 pt-3">
                    <h1 className="max-w-[820px] font-semibold" style={{ ...titleStyle, fontSize: 74 }}>{textElement("title", slide.title, 74, theme.ink)}</h1>
                    {bullets}
                  </div>
                  <div className="min-h-0 min-w-0"><VisualPanel slide={slide} theme={theme} textElement={textElement} /></div>
                </div>
              )}
            </motion.div>
            <motion.div variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }} className="absolute bottom-8 right-0 flex items-center gap-3 text-[18px]" style={{ color: slide.layout === "close" ? theme.card : theme.muted }}>
              <Icon className="h-6 w-6" aria-hidden />
              <span>{slide.layout}</span>
            </motion.div>
          </motion.div>
        </div>
        {slide.media?.map((media) => (
          <SlideMedia
            key={media.id}
            media={media}
            selected={selectedMediaId === media.id}
            editable={editable}
            scale={scale}
            onSelect={onMediaSelect}
            onChange={onMediaChange}
          />
        ))}
      </div>
    </div>
  );
}
