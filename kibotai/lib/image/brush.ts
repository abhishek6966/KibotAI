export type Point = { x: number; y: number };

export function mapPointer(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }, bitmapWidth: number, bitmapHeight: number): Point {
  const width = rect.width || 1;
  const height = rect.height || 1;
  return {
    x: ((clientX - rect.left) / width) * bitmapWidth,
    y: ((clientY - rect.top) / height) * bitmapHeight,
  };
}

export function ringCenter(clientX: number, clientY: number, rect: { left: number; top: number }) {
  return { x: clientX - rect.left, y: clientY - rect.top };
}

/** Spacing is about 15% of the diameter so a sparse drag still fills the gaps. */
export function interpolateStroke(from: Point, to: Point, diameter: number): Point[] {
  const spacing = Math.max(1, diameter * 0.15);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(distance / spacing));
  const points: Point[] = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    points.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  return points;
}

export function stampKind(tip: "round" | "square" | "soft" | "textured", hardness: number) {
  if (tip === "square") return "rect" as const;
  if (tip === "textured") return "texture" as const;
  if (tip === "soft" || hardness < 100) return "radial" as const;
  return "disc" as const;
}

export function paintsFromPointer(button: number, buttons: number) {
  if (button === 2 || button === 1) return false;
  if ((buttons & 1) === 0 && buttons !== 0) return false;
  return true;
}
