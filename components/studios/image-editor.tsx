"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BoxSelect,
  Brush,
  Contrast,
  Droplets,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  Frame,
  Grid3x3,
  Group,
  Highlighter,
  Layers as LayersIcon,
  Lasso,
  Paintbrush,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Square,
  Stamp,
  SunMedium,
  Type,
  Undo2,
  WandSparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Range } from "@/components/ui/bits";
import { Select } from "@/components/ui/select";
import { Tip, TipContent, TipTrigger } from "@/components/ui/menu";
import { interpolateStroke, paintsFromPointer, stampKind } from "@/lib/image/brush";
import {
  bicubicUpscale,
  boxBlurRegion,
  cloneStamp,
  dodgeBurnRegion,
  fitZoom,
  flipHorizontal,
  flipVertical,
  floodSelect,
  healStamp,
  mapCanvasPoint,
  marqueeMask,
  nextZoom,
  sharpenRegion,
  smudgeStamp,
  type Rgba,
} from "@/lib/image/ops";

type Tool = "marquee" | "wand" | "mask" | "paint" | "eraser" | "smudge" | "clone" | "heal" | "blur" | "sharpen" | "dodge" | "burn" | "eyedropper";
type TipKind = "round" | "square" | "soft" | "textured";
type Overlay = {
  id: string;
  name: string;
  kind: "adjust" | "text" | "shape" | "group";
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
  exposure: number;
  vibrance: number;
  temperature: number;
  hue: number;
  vignette: number;
};

const PRESETS = [
  { id: "ig", label: "Instagram", w: 1080, h: 1080 },
  { id: "yt", label: "YouTube thumbnail", w: 1280, h: 720 },
  { id: "li", label: "LinkedIn", w: 1200, h: 627 },
  { id: "story", label: "Story", w: 1080, h: 1920 },
];
const AI = [
  { id: "enhance", label: "Enhance" },
  { id: "relight", label: "Relight" },
  { id: "change sky", label: "Change sky" },
  { id: "swap background", label: "Swap background" },
  { id: "expand", label: "Expand" },
  { id: "face restore", label: "Face restore" },
  { id: "colorize", label: "Colorize" },
  { id: "edit text", label: "Edit text" },
  { id: "style transfer", label: "Style transfer" },
  { id: "variations", label: "Variations" },
  { id: "upscale-2", label: "Upscale 2x" },
  { id: "upscale-4", label: "Upscale 4x" },
  { id: "remove object", label: "Remove object" },
] as const;
const BLENDS: { value: GlobalCompositeOperation; label: string }[] = [
  { value: "source-over", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "darken", label: "Darken" },
  { value: "lighten", label: "Lighten" },
  { value: "soft-light", label: "Soft light" },
  { value: "color-dodge", label: "Color dodge" },
  { value: "color-burn", label: "Color burn" },
];
const GROUPS: { label: string; tools: { id: Tool; label: string; shortcut: string; icon: typeof Brush }[] }[] = [
  {
    label: "Selection",
    tools: [
      { id: "marquee", label: "Marquee", shortcut: "M", icon: BoxSelect },
      { id: "wand", label: "Wand", shortcut: "W", icon: WandSparkles },
      { id: "mask", label: "Mask", shortcut: "Q", icon: Lasso },
    ],
  },
  {
    label: "Paint",
    tools: [
      { id: "paint", label: "Paint", shortcut: "B", icon: Paintbrush },
      { id: "eraser", label: "Eraser", shortcut: "E", icon: Eraser },
      { id: "smudge", label: "Smudge", shortcut: "R", icon: Droplets },
    ],
  },
  {
    label: "Retouch",
    tools: [
      { id: "clone", label: "Clone", shortcut: "S", icon: Stamp },
      { id: "heal", label: "Heal", shortcut: "J", icon: Highlighter },
      { id: "blur", label: "Blur", shortcut: "U", icon: Contrast },
      { id: "sharpen", label: "Sharpen", shortcut: "P", icon: Sparkles },
      { id: "dodge", label: "Dodge", shortcut: "O", icon: SunMedium },
      { id: "burn", label: "Burn", shortcut: "N", icon: Frame },
    ],
  },
];

function toImageData(image: Rgba) {
  return new ImageData(new Uint8ClampedArray(image.data), image.width, image.height);
}

function blankOverlay(partial: Partial<Overlay> & Pick<Overlay, "name" | "kind">): Overlay {
  return {
    id: crypto.randomUUID(),
    visible: true,
    locked: false,
    opacity: 1,
    blend: "source-over",
    text: "",
    font: "Inter",
    fontSize: 32,
    fill: "111827",
    x: 48,
    y: 64,
    exposure: 0,
    vibrance: 0,
    temperature: 0,
    hue: 0,
    vignette: 0,
    ...partial,
  };
}

function readRgba(canvas: HTMLCanvasElement): Rgba {
  const ctx = canvas.getContext("2d")!;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: image.data };
}

function writeRgba(canvas: HTMLCanvasElement, image: Rgba) {
  canvas.getContext("2d")!.putImageData(toImageData(image), 0, 0);
}

export function ImageEditor({ id, title, src }: { id: string; title: string; src: string }) {
  const view = useRef<HTMLCanvasElement>(null);
  const pixels = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  const mask = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const history = useRef<{ pixels: ImageData; mask: ImageData }[]>([]);
  const future = useRef<{ pixels: ImageData; mask: ImageData }[]>([]);
  const drawing = useRef(false);
  const panning = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const cloneSource = useRef<{ x: number; y: number } | null>(null);
  const cloneOffset = useRef<{ x: number; y: number } | null>(null);
  const space = useRef(false);
  const marqueeStart = useRef<{ x: number; y: number } | null>(null);
  const selection = useRef<Uint8Array | null>(null);
  const prevTool = useRef<Tool>("paint");

  const [tool, setTool] = useState<Tool>("paint");
  const [size, setSize] = useState(32);
  const [hardness, setHardness] = useState(80);
  const [opacity, setOpacity] = useState(100);
  const [color, setColor] = useState("#111827");
  const [swatches, setSwatches] = useState(["#111827", "#ffffff", "#10b981", "#3b82f6", "#ef4444"]);
  const [tip, setTip] = useState<TipKind>("round");
  const [blend, setBlend] = useState<GlobalCompositeOperation>("source-over");
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(false);
  const [maskOn, setMaskOn] = useState(true);
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [status, setStatus] = useState("");
  const [strokes, setStrokes] = useState(0);
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [cursor, setCursor] = useState<{ x: number; y: number; show: boolean }>({ x: 0, y: 0, show: false });
  const [open, setOpen] = useState<Record<string, boolean>>({ Layers: true, "AI tools": true, Export: true });
  const [variants, setVariants] = useState<string[]>([]);
  const [tolerance, setTolerance] = useState(32);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const composite = useCallback(() => {
    const canvas = view.current;
    const photo = pixels.current;
    const maskCanvas = mask.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !photo || !ctx || !canvas.width) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0);
    if (overlays.some((layer) => layer.visible && layer.kind === "adjust")) {
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = image.data;
      for (const layer of overlays) {
        if (!layer.visible || layer.kind !== "adjust") continue;
        for (let i = 0; i < data.length; i += 4) {
          let r = data[i];
          let g = data[i + 1];
          let b = data[i + 2];
          const exp = 1 + layer.exposure;
          r = Math.min(255, r * exp + layer.temperature * 20);
          b = Math.min(255, Math.max(0, b * exp - layer.temperature * 20));
          g = Math.min(255, g * exp);
          const avg = (r + g + b) / 3;
          r += (r - avg) * layer.vibrance;
          g += (g - avg) * layer.vibrance;
          b += (b - avg) * layer.vibrance;
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
        }
      }
      ctx.putImageData(image, 0, 0);
    }
    for (const layer of overlays) {
      if (!layer.visible || layer.kind === "adjust") continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend;
      ctx.fillStyle = `#${layer.fill}`;
      ctx.font = `${layer.fontSize}px ${layer.font}, sans-serif`;
      if (layer.kind === "text") ctx.fillText(layer.text || "Text", layer.x, layer.y);
      else if (layer.kind === "shape") ctx.fillRect(layer.x, layer.y, 120, 72);
      ctx.restore();
    }
    if (maskOn && maskCanvas) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.restore();
    }
    if (marquee) {
      ctx.save();
      ctx.strokeStyle = "#22d3ee";
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(marquee.x + 0.5, marquee.y + 0.5, marquee.w, marquee.h);
      ctx.restore();
    }
  }, [overlays, maskOn, marquee]);

  function sizeTo(w: number, h: number, copy?: HTMLCanvasElement | HTMLImageElement) {
    for (const canvas of [view.current, pixels.current, original.current, mask.current]) {
      if (!canvas) continue;
      canvas.width = w;
      canvas.height = h;
    }
    if (copy && pixels.current) pixels.current.getContext("2d")?.drawImage(copy, 0, 0, w, h);
    setDims({ w, h });
    selection.current = null;
    setMarquee(null);
    composite();
  }

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      const long = Math.max(image.width, image.height);
      const scale = long < 64 ? 960 / long : 1;
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      sizeTo(width, height, image);
      original.current?.getContext("2d")?.drawImage(image, 0, 0, width, height);
      const area = scroller.current;
      if (area) setZoom(fitZoom(width, height, area.clientWidth, area.clientHeight));
      history.current = [];
      future.current = [];
    };
    image.src = src;
    // sizeTo/composite close over the latest overlays after load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    composite();
  }, [composite]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.code === "Space") {
        space.current = true;
        event.preventDefault();
      }
      if (event.key === "[") setSize((value) => Math.max(1, value - 5));
      if (event.key === "]") setSize((value) => Math.min(500, value + 5));
      const key = event.key.toLowerCase();
      const map: Record<string, Tool> = { m: "marquee", w: "wand", q: "mask", b: "paint", e: "eraser", r: "smudge", s: "clone", j: "heal", u: "blur", p: "sharpen", o: "dodge", n: "burn", i: "eyedropper" };
      if (!event.metaKey && !event.ctrlKey && map[key]) {
        if (key === "i") prevTool.current = tool;
        setTool(map[key]);
      }
      if ((event.metaKey || event.ctrlKey) && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.metaKey || event.ctrlKey) && (event.key === "=" || event.key === "+")) {
        event.preventDefault();
        setZoom((value) => nextZoom(value, 1));
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "-") {
        event.preventDefault();
        setZoom((value) => nextZoom(value, -1));
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "0") {
        event.preventDefault();
        fit();
      }
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.code === "Space") space.current = false;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
    };
  });

  function point(event: { clientX: number; clientY: number }) {
    const canvas = view.current!;
    return mapCanvasPoint(event.clientX, event.clientY, canvas.getBoundingClientRect(), canvas.width, canvas.height);
  }

  function snapshot() {
    const pix = pixels.current;
    const maskCanvas = mask.current;
    if (!pix || !maskCanvas) return;
    history.current.push({
      pixels: pix.getContext("2d")!.getImageData(0, 0, pix.width, pix.height),
      mask: maskCanvas.getContext("2d")!.getImageData(0, 0, maskCanvas.width, maskCanvas.height),
    });
    if (history.current.length > 40) history.current.shift();
    future.current = [];
    setStrokes((value) => value + 1);
  }

  function restore(entry: { pixels: ImageData; mask: ImageData }) {
    pixels.current?.getContext("2d")?.putImageData(entry.pixels, 0, 0);
    mask.current?.getContext("2d")?.putImageData(entry.mask, 0, 0);
    composite();
  }

  function undo() {
    const pix = pixels.current;
    const maskCanvas = mask.current;
    const previous = history.current.pop();
    if (!pix || !maskCanvas || !previous) return;
    future.current.push({
      pixels: pix.getContext("2d")!.getImageData(0, 0, pix.width, pix.height),
      mask: maskCanvas.getContext("2d")!.getImageData(0, 0, maskCanvas.width, maskCanvas.height),
    });
    restore(previous);
  }

  function redo() {
    const pix = pixels.current;
    const maskCanvas = mask.current;
    const next = future.current.pop();
    if (!pix || !maskCanvas || !next) return;
    history.current.push({
      pixels: pix.getContext("2d")!.getImageData(0, 0, pix.width, pix.height),
      mask: maskCanvas.getContext("2d")!.getImageData(0, 0, maskCanvas.width, maskCanvas.height),
    });
    restore(next);
  }

  function activeMask() {
    if (selection.current) return selection.current;
    if (marquee && pixels.current) return marqueeMask(pixels.current.width, pixels.current.height, marquee.x, marquee.y, marquee.w, marquee.h);
    return null;
  }

  function dab(x: number, y: number, pressure: number) {
    const photo = pixels.current;
    const maskCanvas = mask.current;
    if (!photo) return;
    const radius = Math.max(1, (size * pressure) / 2);
    const sel = activeMask();
    if (tool === "mask" && maskCanvas) {
      const ctx = maskCanvas.getContext("2d")!;
      ctx.save();
      ctx.globalAlpha = opacity / 100;
      ctx.fillStyle = "rgba(225,29,72,0.9)";
      stamp(ctx, x, y, radius, "rgba(225,29,72,0.9)");
      ctx.restore();
      return;
    }
    const ctx = photo.getContext("2d")!;
    if (tool === "paint" || tool === "eraser") {
      const pad = Math.ceil(radius + 2);
      const x0 = Math.max(0, Math.floor(x - pad));
      const y0 = Math.max(0, Math.floor(y - pad));
      const w = Math.min(photo.width - x0, Math.ceil(x + pad) - x0);
      const h = Math.min(photo.height - y0, Math.ceil(y + pad) - y0);
      const before = sel && w > 0 && h > 0 ? ctx.getImageData(x0, y0, w, h) : null;
      ctx.save();
      ctx.globalAlpha = opacity / 100;
      ctx.globalCompositeOperation = tool === "eraser" ? "destination-out" : blend;
      stamp(ctx, x, y, radius, color);
      ctx.restore();
      if (before && sel) {
        const after = ctx.getImageData(x0, y0, w, h);
        for (let yy = 0; yy < h; yy += 1) {
          for (let xx = 0; xx < w; xx += 1) {
            if (sel[(y0 + yy) * photo.width + (x0 + xx)]) continue;
            const i = (yy * w + xx) * 4;
            after.data[i] = before.data[i];
            after.data[i + 1] = before.data[i + 1];
            after.data[i + 2] = before.data[i + 2];
            after.data[i + 3] = before.data[i + 3];
          }
        }
        ctx.putImageData(after, x0, y0);
      }
      return;
    }
    const image = readRgba(photo);
    if (tool === "blur") boxBlurRegion(image, x, y, radius, sel);
    else if (tool === "sharpen") sharpenRegion(image, x, y, radius, 0.55, sel);
    else if (tool === "dodge") dodgeBurnRegion(image, x, y, radius, "dodge", 0.14, sel);
    else if (tool === "burn") dodgeBurnRegion(image, x, y, radius, "burn", 0.14, sel);
    else     if ((tool === "clone" || tool === "heal") && cloneSource.current) {
      const ox = cloneOffset.current?.x ?? 0;
      const oy = cloneOffset.current?.y ?? 0;
      if (tool === "heal") healStamp(image, x, y, x + ox, y + oy, radius, sel);
      else cloneStamp(image, x, y, x + ox, y + oy, radius, opacity / 100, sel);
    } else if (tool === "smudge" && last.current) {
      smudgeStamp(image, last.current.x, last.current.y, x, y, radius, 0.45, sel);
    }
    writeRgba(photo, image);
  }

  function stamp(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string) {
    const kind = stampKind(tip, hardness);
    ctx.beginPath();
    if (kind === "rect") ctx.rect(x - radius, y - radius, radius * 2, radius * 2);
    else ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (kind === "radial") {
      const gradient = ctx.createRadialGradient(x, y, radius * (hardness / 100), x, y, radius);
      gradient.addColorStop(0, fill);
      gradient.addColorStop(1, "transparent");
      ctx.fillStyle = gradient;
    } else ctx.fillStyle = fill;
    if (tip === "textured") {
      for (let i = 0; i < 8; i += 1) ctx.fillRect(x + (i - 4) * 2, y + ((i % 3) - 1) * 2, 2, 2);
      return;
    }
    ctx.fill();
  }

  function pointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (space.current || event.button === 1) {
      panning.current = true;
      last.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (!paintsFromPointer(event.button, event.buttons)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const here = point(event);
    if (tool === "eyedropper") {
      const ctx = view.current?.getContext("2d");
      if (ctx) {
        const px = ctx.getImageData(Math.floor(here.x), Math.floor(here.y), 1, 1).data;
        const hex = `#${[px[0], px[1], px[2]].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
        setColor(hex);
        setSwatches((current) => [hex, ...current.filter((item) => item !== hex)].slice(0, 8));
        setStatus(`Sampled ${hex}`);
      }
      setTool(prevTool.current);
      return;
    }
    if (tool === "clone" && event.altKey) {
      cloneSource.current = here;
      setStatus("Clone source set. Paint to stamp.");
      return;
    }
    if (tool === "wand") {
      const photo = pixels.current;
      if (!photo) return;
      snapshot();
      selection.current = floodSelect(readRgba(photo), here.x, here.y, tolerance);
      setMarquee(null);
      setStatus("Wand selection ready. Edits stay inside it.");
      composite();
      return;
    }
    if (tool === "marquee") {
      marqueeStart.current = here;
      drawing.current = true;
      return;
    }
    if ((tool === "clone" || tool === "heal") && cloneSource.current) {
      cloneOffset.current = { x: cloneSource.current.x - here.x, y: cloneSource.current.y - here.y };
    }
    drawing.current = true;
    snapshot();
    last.current = here;
    dab(here.x, here.y, event.pointerType === "pen" ? Math.max(0.15, event.pressure || 0.5) : 1);
    composite();
  }

  function pointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setCursor({ x: event.clientX - rect.left, y: event.clientY - rect.top, show: true });
    if (panning.current && last.current && scroller.current) {
      scroller.current.scrollLeft -= event.clientX - last.current.x;
      scroller.current.scrollTop -= event.clientY - last.current.y;
      last.current = { x: event.clientX, y: event.clientY };
      return;
    }
    if (!drawing.current) return;
    const here = point(event);
    if (tool === "marquee" && marqueeStart.current) {
      setMarquee({
        x: Math.min(marqueeStart.current.x, here.x),
        y: Math.min(marqueeStart.current.y, here.y),
        w: Math.abs(here.x - marqueeStart.current.x),
        h: Math.abs(here.y - marqueeStart.current.y),
      });
      return;
    }
    if (!last.current) return;
    const pressure = event.pointerType === "pen" ? Math.max(0.15, event.pressure || 0.5) : 1;
    if (tool === "smudge" && pixels.current) {
      const image = readRgba(pixels.current);
      smudgeStamp(image, last.current.x, last.current.y, here.x, here.y, size / 2, 0.45, activeMask());
      writeRgba(pixels.current, image);
    } else {
      for (const sample of interpolateStroke(last.current, here, size)) dab(sample.x, sample.y, pressure);
    }
    last.current = here;
    composite();
  }

  function pointerUp() {
    if (tool === "marquee" && marquee) selection.current = null;
    drawing.current = false;
    panning.current = false;
    last.current = null;
    marqueeStart.current = null;
    composite();
  }

  function fit() {
    const area = scroller.current;
    const photo = pixels.current;
    if (!area || !photo) return;
    setZoom(fitZoom(photo.width, photo.height, area.clientWidth, area.clientHeight));
  }

  function flip(axis: "h" | "v") {
    const photo = pixels.current;
    if (!photo) return;
    snapshot();
    const next = axis === "h" ? flipHorizontal(readRgba(photo)) : flipVertical(readRgba(photo));
    writeRgba(photo, next);
    composite();
  }

  function resizeTo(w: number, h: number) {
    const photo = pixels.current;
    if (!photo) return;
    snapshot();
    const temp = document.createElement("canvas");
    temp.width = photo.width;
    temp.height = photo.height;
    temp.getContext("2d")!.drawImage(photo, 0, 0);
    sizeTo(w, h, temp);
  }

  async function download(kind: "png" | "jpeg" | "webp") {
    const canvas = view.current;
    if (!canvas) return;
    const mime = kind === "png" ? "image/png" : kind === "jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92));
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${title || "image"}.${kind === "jpeg" ? "jpg" : kind}`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function saveProject() {
    const canvas = view.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const form = new FormData();
    form.set("image", blob, "image.png");
    form.set("project", JSON.stringify({ title, overlays, color, size, tool, blend }));
    const response = await fetch(`/api/images/${id}/project`, { method: "POST", body: form });
    const body = await response.json();
    if (!response.ok) {
      setStatus(body.error || "Could not save the project.");
      return;
    }
    setStatus("Project saved.");
    return body.href as string;
  }

  async function share() {
    const href = (await saveProject()) || `/images/${id}/edit`;
    const url = new URL(href, window.location.origin).toString();
    await navigator.clipboard.writeText(url);
    setStatus(`Link copied: ${url}`);
  }

  async function ai(mode: string) {
    if (mode === "upscale-2" || mode === "upscale-4") {
      const photo = pixels.current;
      if (!photo) return;
      snapshot();
      const factor = mode === "upscale-4" ? 4 : 2;
      const next = bicubicUpscale(readRgba(photo), factor);
      const temp = document.createElement("canvas");
      temp.width = next.width;
      temp.height = next.height;
      temp.getContext("2d")!.putImageData(toImageData(next), 0, 0);
      sizeTo(next.width, next.height, temp);
      setStatus(`Upscaled ${factor}× on this machine.`);
      return;
    }
    const canvas = view.current;
    const maskCanvas = mask.current;
    if (!canvas) return;
    setStatus("Calling an image model…");
    const form = new FormData();
    form.set("prompt", title || mode);
    form.set("mode", mode);
    const imageBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!imageBlob) return;
    form.set("image", imageBlob, "image.png");
    const maskBlob = await new Promise<Blob | null>((resolve) => maskCanvas?.toBlob(resolve));
    if (maskBlob && maskOn) form.set("mask", maskBlob, "mask.png");
    const response = await fetch("/api/images/edit", { method: "POST", body: form });
    const body = await response.json();
    if (!response.ok) {
      setStatus(body.error || "Add a Gemini or OpenAI image key to run this.");
      return;
    }
    if (mode === "variations") setVariants((current) => [body.preview, ...current].slice(0, 6));
    const image = new Image();
    image.onload = () => {
      snapshot();
      sizeTo(image.width, image.height, image);
      setStatus("Edit applied.");
    };
    image.src = body.preview;
  }

  const screenRadius = (size * zoom) / 2;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--sidebar,#0b1220)] text-ink">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-3 py-2">
        <Link href="/images" className="text-sm text-muted hover:text-ink">Image Studio</Link>
        <span className="max-w-[220px] truncate text-sm font-medium">{title}</span>
        <div className="mx-2 h-6 w-px bg-line" />
        <label className="flex items-center gap-2 text-xs">Size
          <Range label="Brush size" value={size} min={1} max={400} onChange={setSize} className="w-36" />
          <span className="w-8 tabular-nums">{size}</span>
        </label>
        <div className="flex gap-1">
          {(["round", "square", "soft", "textured"] as const).map((item) => (
            <Button key={item} size="sm" variant={tip === item ? "default" : "secondary"} onClick={() => setTip(item)}>{item}</Button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs">Hard
          <Range label="Hardness" value={hardness} min={0} max={100} onChange={setHardness} className="w-24" />
        </label>
        <label className="flex items-center gap-2 text-xs">Opacity
          <Range label="Opacity" value={opacity} min={1} max={100} onChange={setOpacity} className="w-24" />
        </label>
        <label className="flex items-center gap-1 text-xs">Colour
          <input aria-label="Colour" type="color" value={color} onChange={(event) => { setColor(event.target.value); setSwatches((current) => [event.target.value, ...current.filter((item) => item !== event.target.value)].slice(0, 8)); }} className="h-8 w-8 rounded border border-line bg-transparent" />
        </label>
        <div className="flex gap-1">
          {swatches.map((swatch) => (
            <button key={swatch} type="button" aria-label={swatch} className="h-6 w-6 rounded-full border border-line" style={{ background: swatch }} onClick={() => setColor(swatch)} />
          ))}
        </div>
        <Button size="sm" variant={tool === "eyedropper" ? "default" : "secondary"} onClick={() => { prevTool.current = tool; setTool("eyedropper"); }}>
          <Pipette className="h-4 w-4" /> Eyedropper
        </Button>
        {tool === "wand" ? (
          <label className="flex items-center gap-2 text-xs">Tolerance
            <Range label="Wand tolerance" value={tolerance} min={4} max={80} onChange={setTolerance} className="w-24" />
          </label>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Tools" className="flex w-14 shrink-0 flex-col gap-3 overflow-auto border-r border-line bg-surface py-3">
          {GROUPS.map((group) => (
            <div key={group.label} className="flex flex-col items-center gap-1">
              <p className="px-1 text-[9px] uppercase tracking-wide text-muted">{group.label}</p>
              {group.tools.map((item) => {
                const Icon = item.icon;
                return (
                  <Tip key={item.id}>
                    <TipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`${item.label} ${item.shortcut}`}
                        aria-pressed={tool === item.id}
                        onClick={() => setTool(item.id)}
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${tool === item.id ? "bg-ink text-white" : "text-ink hover:bg-sidebar"}`}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    </TipTrigger>
                    <TipContent>{item.label} ({item.shortcut})</TipContent>
                  </Tip>
                );
              })}
            </div>
          ))}
        </nav>

        <div
          ref={scroller}
          className="relative min-h-0 min-w-0 flex-1 overflow-auto bg-[#111827]"
          onWheel={(event) => {
            if (!(event.ctrlKey || event.metaKey)) return;
            event.preventDefault();
            setZoom((value) => nextZoom(value, event.deltaY < 0 ? 1 : -1));
          }}
        >
          <div className="flex min-h-full min-w-full items-center justify-center p-8">
            <div
              className="relative"
              style={{
                width: Math.max(1, dims.w * zoom),
                height: Math.max(1, dims.h * zoom),
                backgroundImage: "linear-gradient(45deg,#cbd5e1 25%,transparent 25%),linear-gradient(-45deg,#cbd5e1 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#cbd5e1 75%),linear-gradient(-45deg,transparent 75%,#cbd5e1 75%)",
                backgroundSize: "16px 16px",
                backgroundPosition: "0 0,0 8px,8px -8px,-8px 0",
                backgroundColor: "#e2e8f0",
              }}
            >
              <canvas ref={original} className="hidden" />
              <canvas ref={pixels} className="hidden" />
              <canvas ref={mask} className="hidden" />
              <canvas
                ref={view}
                className="relative block touch-none"
                style={{ width: "100%", height: "100%", cursor: space.current || tool === "eyedropper" ? "crosshair" : "none" }}
                onPointerDown={pointerDown}
                onPointerMove={pointerMove}
                onPointerUp={pointerUp}
                onPointerLeave={() => setCursor((current) => ({ ...current, show: false }))}
              />
              {grid ? <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#ffffff55_1px,transparent_1px),linear-gradient(to_bottom,#ffffff55_1px,transparent_1px)] bg-[size:32px_32px]" /> : null}
              {cursor.show && !space.current ? (
                <span aria-hidden className="pointer-events-none absolute border border-white mix-blend-difference" style={{ left: cursor.x - screenRadius, top: cursor.y - screenRadius, width: screenRadius * 2, height: screenRadius * 2, borderRadius: tip === "square" ? 2 : 999 }} />
              ) : null}
            </div>
          </div>
        </div>

        <aside className="w-[280px] shrink-0 overflow-auto border-l border-line bg-surface">
          <Panel title="Layers" icon={<LayersIcon className="h-4 w-4" />} open={open.Layers} onToggle={() => setOpen((current) => ({ ...current, Layers: !current.Layers }))}>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="secondary" onClick={() => setOverlays((current) => [...current, blankOverlay({ name: "Adjust", kind: "adjust" })])}><Contrast className="h-3.5 w-3.5" /> Adjustment</Button>
              <Button size="sm" variant="secondary" onClick={() => setOverlays((current) => [...current, blankOverlay({ name: "Text", kind: "text", text: "Label" })])}><Type className="h-3.5 w-3.5" /> Text</Button>
              <Button size="sm" variant="secondary" onClick={() => setOverlays((current) => [...current, blankOverlay({ name: "Shape", kind: "shape", fill: "10b981" })])}><Square className="h-3.5 w-3.5" /> Shape</Button>
              <Button size="sm" variant="secondary" onClick={() => setOverlays((current) => current.map((layer, index) => index === current.length - 1 ? { ...layer, kind: "group", name: `Group · ${layer.name}` } : layer))}><Group className="h-3.5 w-3.5" /> Group</Button>
            </div>
            <div className="space-y-1.5 pt-2">
              <Select label="Blend" value={blend} onValueChange={(value) => setBlend(value as GlobalCompositeOperation)} options={BLENDS} />
            </div>
            <ul className="mt-2 space-y-1 text-xs">
              <li className="rounded-lg bg-sidebar px-2 py-1">Background raster</li>
              {overlays.map((layer) => (
                <li key={layer.id} className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-sidebar">
                  <button type="button" onClick={() => setOverlays((current) => current.map((item) => item.id === layer.id ? { ...item, visible: !item.visible } : item))}>{layer.visible ? "Hide" : "Show"}</button>
                  <span className="truncate">{layer.name}</span>
                </li>
              ))}
            </ul>
            {overlays.some((layer) => layer.kind === "adjust") ? (
              <div className="mt-2 space-y-1 text-xs">
                {(["exposure", "vibrance", "temperature", "hue", "vignette"] as const).map((key) => (
                  <label key={key} className="block capitalize">{key}
                    <input aria-label={key} type="range" min={-1} max={1} step={0.05} value={overlays.find((layer) => layer.kind === "adjust")?.[key] ?? 0} onChange={(event) => setOverlays((current) => current.map((layer) => layer.kind === "adjust" ? { ...layer, [key]: Number(event.target.value) } : layer))} className="w-full" />
                  </label>
                ))}
              </div>
            ) : null}
          </Panel>
          <Panel title="Canvas presets" icon={<Frame className="h-4 w-4" />} open={open.Presets} onToggle={() => setOpen((current) => ({ ...current, Presets: !current.Presets }))}>
            <div className="flex flex-wrap gap-1">
              {PRESETS.map((preset) => (
                <Button key={preset.id} size="sm" variant="secondary" onClick={() => resizeTo(preset.w, preset.h)}>{preset.label}</Button>
              ))}
            </div>
          </Panel>
          <Panel title="Transform" icon={<RotateCcw className="h-4 w-4" />} open={open.Transform} onToggle={() => setOpen((current) => ({ ...current, Transform: !current.Transform }))}>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="secondary" onClick={() => flip("h")}><FlipHorizontal className="h-3.5 w-3.5" /> Flip H</Button>
              <Button size="sm" variant="secondary" onClick={() => flip("v")}><FlipVertical className="h-3.5 w-3.5" /> Flip V</Button>
              <Button size="sm" variant={grid ? "default" : "secondary"} onClick={() => setGrid((value) => !value)}><Grid3x3 className="h-3.5 w-3.5" /> Grid</Button>
              <Button size="sm" variant={maskOn ? "default" : "secondary"} onClick={() => setMaskOn((value) => !value)}>Mask</Button>
              <Button size="sm" variant="secondary" onClick={() => { mask.current?.getContext("2d")?.clearRect(0, 0, mask.current.width, mask.current.height); selection.current = null; setMarquee(null); composite(); }}>Clear mask</Button>
            </div>
          </Panel>
          <Panel title="AI tools" icon={<Sparkles className="h-4 w-4" />} open={open["AI tools"]} onToggle={() => setOpen((current) => ({ ...current, "AI tools": !current["AI tools"] }))}>
            <div className="flex flex-wrap gap-1">
              {AI.map((item) => (
                <Button key={item.id} size="sm" variant="secondary" onClick={() => void ai(item.id)}>{item.label}</Button>
              ))}
            </div>
            {variants.length ? (
              <div className="mt-2 flex gap-2">
                {variants.map((url) => (
                  <button key={url} type="button" onClick={() => { const image = new Image(); image.onload = () => { snapshot(); sizeTo(image.width, image.height, image); }; image.src = url; }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="Variant" className="h-12 w-12 rounded border border-line object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </Panel>
          <Panel title="Export" icon={<Plus className="h-4 w-4" />} open={open.Export} onToggle={() => setOpen((current) => ({ ...current, Export: !current.Export }))}>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="secondary" onClick={() => void download("png")}>PNG</Button>
              <Button size="sm" variant="secondary" onClick={() => void download("jpeg")}>JPG</Button>
              <Button size="sm" variant="secondary" onClick={() => void download("webp")}>WebP</Button>
              <Button size="sm" variant="secondary" onClick={() => void saveProject()}>Save project</Button>
              <Button size="sm" variant="secondary" onClick={() => void share()}>Share link</Button>
            </div>
          </Panel>
        </aside>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-3 py-1.5 text-xs">
        <Button size="sm" variant="secondary" onClick={fit}>Fit</Button>
        <Button size="sm" variant="ghost" onClick={() => setZoom((value) => nextZoom(value, -1))} aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></Button>
        <Range label="Zoom" value={Math.round(zoom * 100)} min={25} max={400} onChange={(value) => setZoom(value / 100)} className="w-40" />
        <Button size="sm" variant="ghost" onClick={() => setZoom((value) => nextZoom(value, 1))} aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></Button>
        <span className="tabular-nums">{Math.round(zoom * 100)}%</span>
        <span className="text-muted">Ctrl+wheel · Space-drag pan</span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="secondary" onClick={undo}><Undo2 className="h-3.5 w-3.5" /> Undo</Button>
          <Button size="sm" variant="secondary" onClick={redo}><Redo2 className="h-3.5 w-3.5" /> Redo</Button>
          <Dialog>
            <DialogTrigger asChild><Button size="sm" variant="ghost">Shortcuts</Button></DialogTrigger>
            <DialogContent className="w-[min(440px,calc(100vw-24px))] p-6">
              <DialogTitle>Shortcuts</DialogTitle>
              <ul className="mt-3 space-y-1 text-sm text-muted">
                <li>M marquee · W wand · B paint · E eraser · S clone · J heal · I eyedropper</li>
                <li>[ and ] brush size · Alt-click clone source</li>
                <li>Ctrl/Cmd Z undo · Shift+Z redo · Ctrl+0 fit</li>
                <li>Ctrl+wheel zoom · Space-drag pan</li>
              </ul>
            </DialogContent>
          </Dialog>
        </div>
        <span className="text-muted">{strokes} strokes · {dims.w}×{dims.h}</span>
        {status ? <span role="status" className="max-w-sm truncate text-muted">{status}</span> : null}
      </footer>
    </div>
  );
}

function Panel({ title, icon, open, onToggle, children }: { title: string; icon: ReactNode; open?: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="border-b border-line">
      <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium" onClick={onToggle} aria-expanded={open}>
        {icon}
        {title}
        <span className="ml-auto text-xs text-muted">{open ? "Hide" : "Show"}</span>
      </button>
      {open ? <div className="space-y-2 px-3 pb-3">{children}</div> : null}
    </section>
  );
}
