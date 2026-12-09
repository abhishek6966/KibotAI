"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Range, TextInput } from "@/components/ui/bits";
import { interpolateStroke, mapPointer, paintsFromPointer, ringCenter, stampKind } from "@/lib/image/brush";
import { classifyEdit, shouldSendMask } from "@/lib/image/instruct";
import { Select } from "@/components/ui/select";

type Tool = "paint" | "eraser" | "mask" | "clone" | "heal" | "blur" | "sharpen" | "smudge" | "dodge" | "burn" | "marquee" | "wand";
type Layer = {
  id: string;
  name: string;
  kind: "adjust" | "text" | "shape";
  visible: boolean;
  locked: boolean;
  opacity: number;
  blend: GlobalCompositeOperation;
  text: string;
  font: string;
  fontSize: number;
  fill: string;
  x: number;
  y: number;
  shadow: boolean;
  stroke: boolean;
  glow: boolean;
  exposure: number;
  vibrance: number;
  temperature: number;
  hue: number;
  sharpen: number;
  vignette: number;
};

const TOOLS: Tool[] = ["paint", "eraser", "mask", "clone", "heal", "blur", "sharpen", "smudge", "dodge", "burn", "marquee", "wand"];
const PRESETS = [
  { id: "ig", label: "Instagram", w: 1080, h: 1080 },
  { id: "yt", label: "YouTube thumbnail", w: 1280, h: 720 },
  { id: "li", label: "LinkedIn", w: 1200, h: 627 },
  { id: "story", label: "Story", w: 1080, h: 1920 },
];
const AI = ["Enhance", "Relight", "Change sky", "Swap background", "Expand", "Face restore", "Colorize", "Edit text", "Style transfer", "Variations", "Upscale 2x", "Upscale 4x", "Remove object"] as const;
const BLENDS: { value: GlobalCompositeOperation; label: string }[] = [
  { value: "source-over", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "darken", label: "Darken" },
  { value: "lighten", label: "Lighten" },
  { value: "color-dodge", label: "Color dodge" },
  { value: "color-burn", label: "Color burn" },
  { value: "hard-light", label: "Hard light" },
  { value: "soft-light", label: "Soft light" },
  { value: "difference", label: "Difference" },
  { value: "exclusion", label: "Exclusion" },
  { value: "hue", label: "Hue" },
  { value: "saturation", label: "Saturation" },
  { value: "color", label: "Color" },
  { value: "luminosity", label: "Luminosity" },
];
const FONTS = ["Inter", "Fraunces", "Libre Baskerville"];

function blankLayer(partial: Partial<Layer> & Pick<Layer, "name" | "kind">): Layer {
  return {
    id: crypto.randomUUID(), visible: true, locked: false, opacity: 1, blend: "source-over", text: "", font: "Inter", fontSize: 32, fill: "111827", x: 40, y: 40,
    shadow: false, stroke: false, glow: false, exposure: 0, vibrance: 0, temperature: 0, hue: 0, sharpen: 0, vignette: 0, ...partial,
  };
}

export function ImageEditor({ title, src }: { title: string; src: string }) {
  const view = useRef<HTMLCanvasElement>(null);
  const paint = useRef<HTMLCanvasElement>(null);
  const mask = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  const history = useRef<ImageData[]>([]);
  const future = useRef<ImageData[]>([]);
  const source = useRef<{ x: number; y: number } | null>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState(32);
  const [hardness, setHardness] = useState(80);
  const [opacity, setOpacity] = useState(100);
  const [flow, setFlow] = useState(100);
  const [spacing, setSpacing] = useState(25);
  const [color, setColor] = useState("#111827");
  const [swatches, setSwatches] = useState<string[]>(["#111827", "#ffffff", "#10b981"]);
  const [blend, setBlend] = useState<GlobalCompositeOperation>("source-over");
  const [tool, setTool] = useState<Tool>("paint");
  const [tip, setTip] = useState<"round" | "square" | "soft" | "textured">("round");
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState<{ x: number; y: number; show: boolean }>({ x: 0, y: 0, show: false });
  const [layers, setLayers] = useState<Layer[]>([]);
  const [maskOn, setMaskOn] = useState(true);
  const [compare, setCompare] = useState(0);
  const [versions, setVersions] = useState<string[]>([]);
  const [variants, setVariants] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [strokes, setStrokes] = useState(0);
  const [grid, setGrid] = useState(false);

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500&family=Inter:wght@400;600&family=Libre+Baskerville&display=swap";
    document.head.appendChild(link);
    return () => link.remove();
  }, []);

  function ensure(canvas: HTMLCanvasElement | null, w: number, h: number) {
    if (!canvas) return;
    canvas.width = w;
    canvas.height = h;
  }

  function composite() {
    const canvas = view.current;
    const photo = base.current;
    const strokesCanvas = paint.current;
    const maskCanvas = mask.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !photo || !strokesCanvas || !ctx || !canvas.width) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (const layer of layers) {
      if (!layer.visible || layer.kind !== "adjust") continue;
      const data = pixels.data;
      for (let i = 0; i < data.length; i += 4) {
        let r = data[i]; let g = data[i + 1]; let b = data[i + 2];
        const exp = 1 + layer.exposure;
        r = Math.min(255, r * exp + layer.temperature * 20);
        b = Math.min(255, b * exp - layer.temperature * 20);
        g = Math.min(255, g * exp);
        const avg = (r + g + b) / 3;
        const vib = layer.vibrance;
        r += (r - avg) * vib; g += (g - avg) * vib; b += (b - avg) * vib;
        if (layer.hue) { const t = r; r = g; g = b; b = t; }
        data[i] = r; data[i + 1] = g; data[i + 2] = b;
      }
      if (layer.vignette) {
        const cx = canvas.width / 2; const cy = canvas.height / 2;
        const max = Math.hypot(cx, cy);
        for (let y = 0; y < canvas.height; y += 1) {
          for (let x = 0; x < canvas.width; x += 1) {
            const d = Math.hypot(x - cx, y - cy) / max;
            const index = (y * canvas.width + x) * 4;
            const shade = 1 - d * layer.vignette;
            data[index] *= shade; data[index + 1] *= shade; data[index + 2] *= shade;
          }
        }
      }
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.drawImage(strokesCanvas, 0, 0);
    for (const layer of layers) {
      if (!layer.visible || layer.kind === "adjust") continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend;
      if (layer.shadow) { ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6; }
      if (layer.glow) { ctx.shadowColor = "#10b981"; ctx.shadowBlur = 18; }
      ctx.fillStyle = `#${layer.fill}`;
      ctx.strokeStyle = `#${layer.fill}`;
      ctx.lineWidth = layer.stroke ? 3 : 0;
      ctx.font = `${layer.fontSize}px ${layer.font}`;
      if (layer.kind === "text") {
        ctx.fillText(layer.text, layer.x, layer.y);
        if (layer.stroke) ctx.strokeText(layer.text, layer.x, layer.y);
      } else {
        ctx.fillRect(layer.x, layer.y, 120, 72);
        if (layer.stroke) ctx.strokeRect(layer.x, layer.y, 120, 72);
      }
      ctx.restore();
    }
    if (maskOn && maskCanvas) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.restore();
    }
  }

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const long = Math.max(image.width, image.height);
      const scale = long < 64 ? 960 / long : 1;
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      for (const canvas of [view.current, paint.current, mask.current, base.current, original.current]) ensure(canvas, width, height);
      const baseCtx = base.current?.getContext("2d");
      const originalCtx = original.current?.getContext("2d");
      if (baseCtx) baseCtx.imageSmoothingEnabled = true;
      if (originalCtx) originalCtx.imageSmoothingEnabled = true;
      baseCtx?.drawImage(image, 0, 0, width, height);
      originalCtx?.drawImage(image, 0, 0, width, height);
      const maskCtx = mask.current?.getContext("2d");
      if (maskCtx && mask.current) {
        maskCtx.clearRect(0, 0, mask.current.width, mask.current.height);
      }
      composite();
    };
    image.src = src;
    // composite closes over the latest layers after the image arrives via the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => { composite(); }, [layers, maskOn]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "[") setSize((value) => Math.max(1, value - 5));
      if (event.key === "]") setSize((value) => Math.min(500, value + 5));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const canvas = view.current!;
    const mapped = mapPointer(event.clientX, event.clientY, rect, canvas.width, canvas.height);
    return { ...mapped, pressure: event.pointerType === "pen" ? Math.max(0.15, event.pressure || 0.5) : 1 };
  }

  function snapshot() {
    const ctx = paint.current?.getContext("2d");
    if (!ctx || !paint.current) return;
    history.current.push(ctx.getImageData(0, 0, paint.current.width, paint.current.height));
    if (history.current.length > 30) history.current.shift();
    future.current = [];
    setStrokes((value) => value + 1);
  }

  function undo() {
    const ctx = paint.current?.getContext("2d");
    const previous = history.current.pop();
    if (!ctx || !paint.current || !previous) return;
    future.current.push(ctx.getImageData(0, 0, paint.current.width, paint.current.height));
    ctx.putImageData(previous, 0, 0);
    composite();
  }

  function redo() {
    const ctx = paint.current?.getContext("2d");
    const next = future.current.pop();
    if (!ctx || !next) return;
    if (paint.current) history.current.push(ctx.getImageData(0, 0, paint.current.width, paint.current.height));
    ctx.putImageData(next, 0, 0);
    composite();
  }

  function dab(x: number, y: number, pressure: number) {
    const target = tool === "mask" ? mask.current : paint.current;
    const ctx = target?.getContext("2d");
    if (!ctx) return;
    const radius = (size * pressure) / 2;
    ctx.save();
    ctx.globalAlpha = (opacity / 100) * (flow / 100);
    ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : blend;
    if (tool === "mask") { ctx.fillStyle = "rgba(225,29,72,0.85)"; ctx.globalCompositeOperation = "source-over"; }
    else if (tool === "dodge") ctx.fillStyle = "rgba(255,255,255,0.25)";
    else if (tool === "burn") ctx.fillStyle = "rgba(0,0,0,0.25)";
    else if (tool === "clone" && source.current && base.current) {
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(base.current, source.current.x - radius, source.current.y - radius, radius * 2, radius * 2, x - radius, y - radius, radius * 2, radius * 2);
      ctx.restore();
      return;
    } else ctx.fillStyle = color;
    ctx.beginPath();
    const kind = stampKind(tip, hardness);
    if (kind === "rect") ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
    else ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (kind === "radial") {
      const gradient = ctx.createRadialGradient(x, y, radius * (hardness / 100), x, y, radius);
      gradient.addColorStop(0, tool === "mask" ? "rgba(225,29,72,0.85)" : color);
      gradient.addColorStop(1, "transparent");
      ctx.fillStyle = gradient;
    }
    if (tip === "textured") {
      for (let i = 0; i < 5; i += 1) ctx.fillRect(x + (i - 2) * 2, y + ((i % 2) - 0.5) * 3, 2, 2);
    }
    ctx.fill();
    ctx.restore();
  }

  function pointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!paintsFromPointer(event.button, event.buttons)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const here = point(event);
    if (tool === "clone" && event.altKey) { source.current = here; setStatus("Clone source set."); return; }
    if (tool === "wand") { flood(here.x, here.y); return; }
    drawing.current = true;
    snapshot();
    last.current = here;
    dab(here.x, here.y, here.pressure);
    composite();
  }

  function pointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ring = ringCenter(event.clientX, event.clientY, rect);
    setCursor({ x: ring.x, y: ring.y, show: true });
    if (!drawing.current || !last.current) return;
    if (!paintsFromPointer(event.button, event.buttons)) return;
    const here = point(event);
    const samples = interpolateStroke(last.current, here, size);
    for (const sample of samples) dab(sample.x, sample.y, here.pressure);
    if (tool === "smudge" && base.current) {
      const ctx = paint.current?.getContext("2d");
      ctx?.drawImage(base.current, last.current.x, last.current.y, size, size, here.x, here.y, size, size);
    }
    last.current = here;
    composite();
  }

  function flood(x: number, y: number) {
    const ctx = mask.current?.getContext("2d");
    const photo = base.current?.getContext("2d");
    if (!ctx || !photo || !mask.current || !base.current) return;
    snapshot();
    const sample = photo.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    ctx.fillStyle = "rgba(225,29,72,0.85)";
    const region = 24;
    ctx.fillRect(x - region, y - region, region * 2, region * 2);
    setStatus(`Selected around ${sample[0]},${sample[1]},${sample[2]}.`);
    composite();
  }

  function resizeTo(w: number, h: number) {
    const photo = base.current;
    if (!photo) return;
    const next = document.createElement("canvas");
    next.width = w; next.height = h;
    const ctx = next.getContext("2d");
    ctx?.drawImage(photo, 0, 0, w, h);
    ensure(base.current, w, h);
    ensure(view.current, w, h);
    ensure(paint.current, w, h);
    ensure(mask.current, w, h);
    base.current?.getContext("2d")?.drawImage(next, 0, 0);
    composite();
  }

  function download(kind: "png" | "jpeg" | "webp", quality = 0.92) {
    const link = document.createElement("a");
    link.href = view.current?.toDataURL(kind === "png" ? "image/png" : kind === "jpeg" ? "image/jpeg" : "image/webp", quality) ?? "";
    link.download = `${title || "image"}.${kind === "jpeg" ? "jpg" : kind}`;
    link.click();
  }

  function saveProject() {
    const payload = JSON.stringify({ title, layers, color, size });
    localStorage.setItem(`kibotai-image-${title}`, payload);
    const versionsKey = `kibotai-image-versions-${title}`;
    const prior = JSON.parse(localStorage.getItem(versionsKey) || "[]") as string[];
    const next = [view.current?.toDataURL("image/png") ?? "", ...prior].slice(0, 6);
    localStorage.setItem(versionsKey, JSON.stringify(next));
    setVersions(next);
    const blob = new Blob([payload], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${title || "image"}.kibotai.json`;
    link.click();
    setStatus("Project saved in this browser and downloaded.");
  }

  async function ai(mode: string) {
    const plan = classifyEdit(mode);
    if (plan.kind === "local") {
      if (plan.op === "warmth") setLayers((current) => [...current, blankLayer({ name: "Warmth", kind: "adjust", temperature: 0.35 })]);
      if (plan.op === "brightness") setLayers((current) => [...current, blankLayer({ name: "Brightness", kind: "adjust", exposure: 0.2 })]);
      if (plan.op === "text") setLayers((current) => [...current, blankLayer({ name: "Text", kind: "text", text: plan.text || "Hello" })]);
      setStatus("Applied on this machine. No image model was called.");
      return;
    }
    const canvas = view.current;
    const maskCanvas = mask.current;
    if (!canvas) return;
    setStatus("Working…");
    const count = mode === "Variations" ? 3 : 1;
    const urls: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const form = new FormData();
      form.set("prompt", mode);
      form.set("mode", mode.toLowerCase().includes("remove") ? "remove" : mode.toLowerCase().includes("upscale") ? "upscale" : "edit");
      const imageBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
      const maskBlob = await new Promise<Blob | null>((resolve) => maskCanvas?.toBlob(resolve));
      if (!imageBlob) return;
      form.set("image", imageBlob, "image.png");
      const maskInk = Boolean(maskCanvas && maskCanvas.width && shouldSendMask(maskOn, plan));
      if (maskBlob && maskInk) form.set("mask", maskBlob, "mask.png");
      const response = await fetch("/api/images/edit", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) { setStatus(body.error || "Connect an image model to run this."); return; }
      urls.push(body.preview);
    }
    setVariants(urls);
    setStatus(count > 1 ? "Pick a variation." : "Variant ready.");
  }

  const screenRadius = (size / (view.current?.width || size)) * (view.current?.getBoundingClientRect().width || 0) * 0.5;

  return (
    <div className="grid h-full min-h-0 lg:grid-cols-[88px_1fr_280px]">
      <nav aria-label="Tools" className="flex gap-1 overflow-auto border-b border-line bg-sidebar p-2 lg:flex-col lg:border-b-0 lg:border-r">
        {TOOLS.map((item) => <Button key={item} size="sm" variant={tool === item ? "default" : "secondary"} onClick={() => setTool(item)} className="h-auto min-h-9 whitespace-normal px-2 py-1 text-left text-[11px] capitalize">{item}</Button>)}
      </nav>
      <div className={`relative min-h-[50vh] overflow-auto p-4 ${grid ? "bg-[linear-gradient(to_right,#e5e7eb_1px,transparent_1px),linear-gradient(to_bottom,#e5e7eb_1px,transparent_1px)] bg-[size:24px_24px]" : "dotgrid"}`}>
        <div className="relative mx-auto w-fit">
          <canvas ref={original} className="absolute inset-0 h-full w-full" />
          <canvas ref={view} className="relative touch-none" style={{ width: `min(100%, ${Math.round(960 * zoom)}px)`, height: "auto", cursor: "none", clipPath: compare > 0 ? `inset(0 0 0 ${compare}%)` : undefined }} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { drawing.current = false; last.current = null; }} onPointerLeave={() => setCursor((current) => ({ ...current, show: false }))} onWheel={(event) => { event.preventDefault(); setZoom((value) => Math.max(0.5, Math.min(2, value + (event.deltaY < 0 ? 0.1 : -0.1)))); }} />
          <canvas ref={paint} className="hidden" />
          <canvas ref={mask} className="hidden" />
          <canvas ref={base} className="hidden" />
          {cursor.show ? <span aria-hidden className="pointer-events-none absolute border border-ink" style={{ left: cursor.x - screenRadius, top: cursor.y - screenRadius, width: screenRadius * 2, height: screenRadius * 2, borderRadius: tip === "square" ? 2 : 999 }} /> : null}
        </div>
      </div>
      <aside className="max-h-[50vh] space-y-3 overflow-auto border-t border-line bg-surface p-3 lg:max-h-none lg:border-t-0 lg:border-l">
        <Link href="/images" className="text-sm" aria-label="Back to Image Studio">Back to Image Studio</Link>
        <h1 className="truncate font-medium">{title}</h1>
        <Range label="Brush size" value={size} min={1} max={500} onChange={setSize} />
        <TextInput aria-label="Brush size number" type="number" min={1} max={500} value={size} onChange={(event) => setSize(Math.max(1, Math.min(500, Number(event.target.value) || 1)))} className="h-9" />
        <Range label="Hardness" value={hardness} min={0} max={100} onChange={setHardness} />
        <Range label="Opacity" value={opacity} min={1} max={100} onChange={setOpacity} />
        <Range label="Flow" value={flow} min={1} max={100} onChange={setFlow} />
        <Range label="Spacing" value={spacing} min={1} max={100} onChange={setSpacing} />
        <div className="flex flex-wrap gap-1">{(["round", "square", "soft", "textured"] as const).map((item) => <Button key={item} size="sm" variant={tip === item ? "default" : "secondary"} onClick={() => setTip(item)}>{item}</Button>)}</div>
        <label className="block text-xs">Colour <input aria-label="Colour" type="color" value={color} onChange={(event) => { setColor(event.target.value); setSwatches((current) => [event.target.value, ...current.filter((item) => item !== event.target.value)].slice(0, 6)); }} /></label>
        <div className="flex gap-1">{swatches.map((swatch) => <button key={swatch} type="button" aria-label={swatch} className="h-6 w-6 rounded-full border border-line" style={{ background: swatch }} onClick={() => setColor(swatch)} />)}</div>
        <Button size="sm" variant="secondary" onClick={() => setTool("wand")}>Eyedropper uses the wand click</Button>
        <div className="space-y-1.5 pt-1">
          <p className="text-xs leading-5">Blend</p>
          <Select label="Brush blend" value={blend} onValueChange={(value) => setBlend(value as GlobalCompositeOperation)} options={BLENDS} />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => setLayers((current) => [...current, blankLayer({ name: "Adjust", kind: "adjust" })])}>Adjustment</Button>
          <Button size="sm" variant="secondary" onClick={() => setLayers((current) => [...current, blankLayer({ name: "Text", kind: "text", text: "Label" })])}>Text</Button>
          <Button size="sm" variant="secondary" onClick={() => setLayers((current) => [...current, blankLayer({ name: "Shape", kind: "shape", fill: "10b981" })])}>Shape</Button>
          <Button size="sm" variant="secondary" onClick={() => setLayers((current) => current.map((layer, layerIndex) => layerIndex === current.length - 1 ? { ...layer, name: `Group · ${layer.name}` } : layer))}>Group top</Button>
        </div>
        <ul className="space-y-1 text-xs">
          {layers.map((layer) => (
            <li key={layer.id} className="flex items-center gap-1">
              <button type="button" onClick={() => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, visible: !item.visible } : item))}>{layer.visible ? "Hide" : "Show"}</button>
              <button type="button" onClick={() => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, locked: !item.locked } : item))}>{layer.locked ? "Unlock" : "Lock"}</button>
              <span className="truncate">{layer.name}</span>
              <button type="button" onClick={() => setLayers((current) => current.map((item) => item.id === layer.id ? { ...item, shadow: !item.shadow, stroke: true, glow: !item.glow } : item))}>Style</button>
            </li>
          ))}
        </ul>
        {layers.some((layer) => layer.kind === "adjust") ? (
          <div className="space-y-1 text-xs">
            {(["exposure", "vibrance", "temperature", "hue", "sharpen", "vignette"] as const).map((key) => (
              <label key={key} className="block capitalize">{key}
                <input aria-label={key} type="range" min={-1} max={1} step={0.05} value={layers.find((layer) => layer.kind === "adjust")?.[key] ?? 0} onChange={(event) => setLayers((current) => current.map((layer) => layer.kind === "adjust" ? { ...layer, [key]: Number(event.target.value) } : layer))} className="w-full" />
              </label>
            ))}
          </div>
        ) : null}
        {layers.some((layer) => layer.kind === "text") ? (
          <div className="space-y-1.5">
            <p className="text-xs leading-5">Font</p>
            <Select label="Font" value={layers.find((layer) => layer.kind === "text")?.font || "Inter"} onValueChange={(value) => setLayers((current) => current.map((layer) => layer.kind === "text" ? { ...layer, font: value } : layer))} options={FONTS.map((font) => ({ value: font, label: font }))} />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-1">{PRESETS.map((preset) => <Button key={preset.id} size="sm" variant="secondary" onClick={() => resizeTo(Math.round(preset.w / 4), Math.round(preset.h / 4))}>{preset.label}</Button>)}</div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => { const ctx = base.current?.getContext("2d"); const photo = base.current; if (!ctx || !photo) return; ctx.save(); ctx.translate(photo.width, 0); ctx.scale(-1, 1); ctx.drawImage(photo, 0, 0); ctx.restore(); composite(); }}>Flip</Button>
          <Button size="sm" variant={maskOn ? "default" : "secondary"} onClick={() => setMaskOn((value) => !value)}>Mask</Button>
          <Button size="sm" variant="secondary" onClick={() => { mask.current?.getContext("2d")?.clearRect(0, 0, mask.current.width, mask.current.height); composite(); }}>Clear mask</Button>
          <Button size="sm" variant="secondary" onClick={() => setGrid((value) => !value)}>Grid</Button>
          <Button size="sm" onClick={undo}>Undo</Button>
          <Button size="sm" variant="secondary" onClick={redo}>Redo</Button>
        </div>
        <Range label="Compare" value={compare} min={0} max={100} onChange={setCompare} />
        <div className="flex flex-wrap gap-1">{AI.map((mode) => <Button key={mode} size="sm" variant="secondary" onClick={() => void ai(mode)}>{mode}</Button>)}</div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="secondary" onClick={() => download("png")}>PNG</Button>
          <Button size="sm" variant="secondary" onClick={() => download("jpeg", 0.9)}>JPG</Button>
          <Button size="sm" variant="secondary" onClick={() => download("webp", 0.9)}>WebP</Button>
          <Button size="sm" variant="secondary" onClick={saveProject}>Save project</Button>
          <Button size="sm" variant="secondary" onClick={() => { void navigator.clipboard.writeText(window.location.href); setStatus("Edit link copied."); }}>Share link</Button>
        </div>
        {variants.length ? <div className="flex gap-2">{variants.map((url) => <button key={url} type="button" onClick={() => { const image = new Image(); image.onload = () => { base.current?.getContext("2d")?.drawImage(image, 0, 0, base.current.width, base.current.height); composite(); }; image.src = url; }}><img src={url} alt="Variant" className="h-12 w-12 rounded border border-line object-cover" /></button>)}</div> : null}
        {versions.length > 1 ? <Button size="sm" variant="secondary" onClick={() => { const image = new Image(); image.onload = () => { base.current?.getContext("2d")?.drawImage(image, 0, 0, base.current.width, base.current.height); composite(); }; image.src = versions[1]; }}>Restore version</Button> : null}
        <Dialog>
          <DialogTrigger asChild><Button size="sm" variant="ghost">Shortcuts</Button></DialogTrigger>
          <DialogContent className="w-[min(420px,calc(100vw-24px))] p-6">
            <DialogTitle>Shortcuts</DialogTitle>
            <ul className="mt-3 space-y-1 text-sm text-muted"><li>[ and ] change brush size</li><li>Ctrl or Cmd Z undoes a stroke</li><li>Alt-click sets the clone source</li><li>A pen uses pressure for the stamp</li></ul>
          </DialogContent>
        </Dialog>
        {status ? <p className="text-xs text-muted" role="status">{status}</p> : null}
        <p className="text-xs text-muted">{strokes} strokes · zoom {Math.round(zoom * 100)}%</p>
      </aside>
    </div>
  );
}
