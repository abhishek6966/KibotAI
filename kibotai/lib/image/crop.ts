export type Crop = { x: number; y: number; w: number; h: number };
export type CropHandle = "move" | "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
export type Bounds = { w: number; h: number };

const MIN = 24;

export const ASPECT_PRESETS = [
  { id: "free", label: "Free", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "3:2", label: "3:2", ratio: 3 / 2 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
] as const;

export function clampCrop(crop: Crop, bounds: Bounds): Crop {
  const w = Math.min(bounds.w, Math.max(MIN, crop.w));
  const h = Math.min(bounds.h, Math.max(MIN, crop.h));
  return {
    x: Math.min(Math.max(0, crop.x), Math.max(0, bounds.w - w)),
    y: Math.min(Math.max(0, crop.y), Math.max(0, bounds.h - h)),
    w,
    h,
  };
}

export function fitAspect(bounds: Bounds, ratio: number | null): Crop {
  if (!ratio) return clampCrop({ x: bounds.w * 0.1, y: bounds.h * 0.1, w: bounds.w * 0.8, h: bounds.h * 0.8 }, bounds);
  let w = bounds.w * 0.8;
  let h = w / ratio;
  if (h > bounds.h * 0.8) {
    h = bounds.h * 0.8;
    w = h * ratio;
  }
  return clampCrop({ x: (bounds.w - w) / 2, y: (bounds.h - h) / 2, w, h }, bounds);
}

export function resizeCrop(start: Crop, handle: CropHandle, dx: number, dy: number, bounds: Bounds, aspect: number | null): Crop {
  if (handle === "move") return clampCrop({ ...start, x: start.x + dx, y: start.y + dy }, bounds);
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  let x = start.x;
  let y = start.y;
  let w = start.w;
  let h = start.h;
  if (handle.includes("e")) w = start.w + dx;
  if (handle.includes("s")) h = start.h + dy;
  if (handle.includes("w")) {
    x = start.x + dx;
    w = start.w - dx;
  }
  if (handle.includes("n")) {
    y = start.y + dy;
    h = start.h - dy;
  }
  if (aspect && aspect > 0) {
    const horizontal = handle === "e" || handle === "w";
    const vertical = handle === "n" || handle === "s";
    if (horizontal || (!vertical && Math.abs(dx) >= Math.abs(dy))) h = w / aspect;
    else w = h * aspect;
    if (handle.includes("w")) x = right - w;
    if (handle.includes("n")) y = bottom - h;
    if (horizontal) y = start.y + (start.h - h) / 2;
    if (vertical) x = start.x + (start.w - w) / 2;
  }
  return clampCrop({ x, y, w, h }, bounds);
}
