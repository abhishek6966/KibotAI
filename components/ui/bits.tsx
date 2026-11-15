"use client";

import * as Tabs from "@radix-ui/react-tabs";
import * as Slider from "@radix-ui/react-slider";
import * as Switch from "@radix-ui/react-switch";
import * as Progress from "@radix-ui/react-progress";
import * as Scroll from "@radix-ui/react-scroll-area";
import { Command } from "cmdk";
import { cn } from "@/lib/utils";
import { composerShell, fieldControl, focusRing, motion } from "@/components/ui/styles";

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium text-ink">{label}</span>
      {children}
      {error ? <span className="text-danger" role="alert">{error}</span> : hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}

export function TextInput(props: React.ComponentProps<"input">) {
  return <input {...props} className={cn(fieldControl, props.className)} />;
}

export function TextArea(props: React.ComponentProps<"textarea">) {
  return <textarea {...props} className={cn(fieldControl, "min-h-28 py-2", props.className)} />;
}

export function Composer({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn(composerShell, className)}>{children}</div>;
}

export function ComposerField(props: React.ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      rows={props.rows ?? 2}
      onInput={(event) => {
        const el = event.currentTarget;
        el.style.height = "auto";
        el.style.height = `${Math.min(160, el.scrollHeight)}px`;
        props.onInput?.(event);
      }}
      className={cn("max-h-40 min-h-12 w-full resize-none border-0 bg-transparent px-3 py-2 text-base text-ink outline-none placeholder:text-muted focus:outline-none focus-visible:outline-none", props.className)}
    />
  );
}

export const TabsRoot = Tabs.Root;
export const TabsList = ({ className, ...props }: React.ComponentProps<typeof Tabs.List>) => (
  <Tabs.List className={cn("inline-flex gap-1 rounded-full bg-sidebar p-1", className)} {...props} />
);
export const TabsTrigger = ({ className, ...props }: React.ComponentProps<typeof Tabs.Trigger>) => (
  <Tabs.Trigger className={cn(`rounded-full px-3 py-1.5 text-sm text-muted data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-sm ${focusRing} ${motion}`, className)} {...props} />
);

export function Range({ value, onChange, min = 0, max = 100, step = 1, label, className }: { value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; label: string; className?: string }) {
  return (
    <Slider.Root className={cn("relative flex h-11 w-full touch-none items-center", className)} value={[value]} min={min} max={max} step={step} onValueChange={(next) => onChange(next[0] ?? value)} aria-label={label}>
      <Slider.Track className="relative h-1.5 grow rounded-full bg-line">
        <Slider.Range className="absolute h-full rounded-full bg-ink" />
      </Slider.Track>
      <Slider.Thumb className={`block h-5 w-5 rounded-full border border-line bg-surface shadow-[var(--shadow)] ${focusRing}`} />
    </Slider.Root>
  );
}

export function Toggle({ checked, onCheckedChange, label }: { checked: boolean; onCheckedChange: (value: boolean) => void; label: string }) {
  return (
    <Switch.Root checked={checked} onCheckedChange={onCheckedChange} aria-label={label} className={`relative h-7 w-12 rounded-full bg-line data-[state=checked]:bg-emerald ${focusRing} ${motion}`}>
      <Switch.Thumb className="block h-5 w-5 translate-x-1 rounded-full bg-white transition-transform duration-[var(--motion)] data-[state=checked]:translate-x-6" />
    </Switch.Root>
  );
}

export function Bar({ value }: { value: number }) {
  return (
    <Progress.Root className="h-2 overflow-hidden rounded-full bg-line" value={value}>
      <Progress.Indicator className="h-full bg-emerald" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </Progress.Root>
  );
}

export function Scroller({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Scroll.Root className={cn("overflow-hidden", className)}>
      <Scroll.Viewport className="h-full w-full">{children}</Scroll.Viewport>
      <Scroll.Scrollbar orientation="vertical" className="w-2 p-0.5">
        <Scroll.Thumb className="rounded-full bg-line" />
      </Scroll.Scrollbar>
    </Scroll.Root>
  );
}

export const Palette = Command;
export function PaletteInput(props: React.ComponentProps<typeof Command.Input>) {
  return <Command.Input {...props} className={cn("h-12 w-full bg-transparent px-1 text-base outline-none", props.className)} />;
}

export function Segmented({ value, options, onChange, label }: { value: string; options: { id: string; label: string }[]; onChange: (id: string) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-full bg-sidebar p-1">
      {options.map((option) => (
        <button key={option.id} type="button" role="tab" aria-selected={value === option.id} onClick={() => onChange(option.id)} className={cn(`rounded-full px-3 py-1.5 text-sm ${focusRing} ${motion}`, value === option.id ? "bg-surface text-ink shadow-sm" : "text-muted")}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function InfoBanner({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-blue-100 bg-info px-4 py-3 text-sm text-info-ink">{children}</div>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md rounded-3xl border border-dashed border-line bg-surface px-6 py-10 text-center">
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="mt-2 text-sm text-muted">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "amber" | "emerald" | "info" | "danger"; className?: string }) {
  const tones = {
    neutral: "bg-sidebar text-ink",
    amber: "bg-amber-soft text-ink",
    emerald: "bg-emerald/15 text-[var(--emerald-ink)]",
    info: "bg-info text-info-ink",
    danger: "bg-danger/10 text-danger",
  };
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <article className={cn("rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow)]", className)}>{children}</article>;
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-md border border-line bg-sidebar px-1.5 py-0.5 text-[11px] text-muted">{children}</kbd>;
}

export function ShimmerLine({ className }: { className?: string }) {
  return <div className={cn("h-3 overflow-hidden rounded-full bg-line", className)}><div className="shimmer h-full w-full" /></div>;
}

export function StatCard({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <article className="rounded-3xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{value}</p>
      {note ? <p className="mt-1 text-xs text-muted">{note}</p> : null}
    </article>
  );
}

export function AreaChart({ points, label }: { points: number[]; label: string }) {
  const max = Math.max(...points, 1);
  const step = points.length > 1 ? 100 / (points.length - 1) : 100;
  const coords = points.map((point, index) => `${index * step},${40 - (point / max) * 34}`).join(" ");
  const area = `0,40 ${coords} 100,40`;
  return (
    <svg viewBox="0 0 100 40" className="h-36 w-full" role="img" aria-label={label}>
      <polygon points={area} fill="#10B981" opacity="0.18" />
      <polyline points={coords} fill="none" stroke="#10B981" strokeWidth="1.4" />
    </svg>
  );
}
