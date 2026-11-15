export type CurveChannel = "rgb" | "r" | "g" | "b";
export type CurvePoint = { x: number; y: number };
export type CurveChannels = Record<CurveChannel, CurvePoint[]>;

const CHANNELS: CurveChannel[] = ["rgb", "r", "g", "b"];

export function identityCurves(): CurveChannels {
  const line = () => [{ x: 0, y: 0 }, { x: 255, y: 255 }];
  return { rgb: line(), r: line(), g: line(), b: line() };
}

function clamp255(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function slopes(points: CurvePoint[]) {
  const secants: number[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const run = points[index + 1].x - points[index].x || 1;
    secants.push((points[index + 1].y - points[index].y) / run);
  }
  const tangent = secants.length ? [secants[0]] : [0];
  for (let index = 1; index < points.length - 1; index += 1) {
    tangent.push(secants[index - 1] * secants[index] <= 0 ? 0 : (secants[index - 1] + secants[index]) / 2);
  }
  if (secants.length) tangent.push(secants[secants.length - 1]);
  for (let index = 0; index < secants.length; index += 1) {
    if (Math.abs(secants[index]) < 1e-6) {
      tangent[index] = 0;
      tangent[index + 1] = 0;
      continue;
    }
    const a = tangent[index] / secants[index];
    const b = tangent[index + 1] / secants[index];
    const sum = a * a + b * b;
    if (sum > 9) {
      const scale = 3 / Math.sqrt(sum);
      tangent[index] = scale * a * secants[index];
      tangent[index + 1] = scale * b * secants[index];
    }
  }
  return tangent;
}

export function normalizePoints(points: CurvePoint[]) {
  const sorted = points
    .map((point) => ({ x: clamp255(point.x), y: clamp255(point.y) }))
    .sort((a, b) => a.x - b.x);
  const unique: CurvePoint[] = [];
  for (const point of sorted) {
    if (unique.length && unique[unique.length - 1].x === point.x) unique[unique.length - 1] = point;
    else unique.push(point);
  }
  if (!unique.length || unique[0].x !== 0) unique.unshift({ x: 0, y: unique[0]?.y ?? 0 });
  if (unique[unique.length - 1].x !== 255) unique.push({ x: 255, y: unique[unique.length - 1].y });
  unique[0] = { x: 0, y: unique[0].y };
  unique[unique.length - 1] = { x: 255, y: unique[unique.length - 1].y };
  return unique;
}

export function sampleCurve(points: CurvePoint[], x: number) {
  const curve = normalizePoints(points);
  const target = clamp255(x);
  if (target <= curve[0].x) return curve[0].y;
  const last = curve[curve.length - 1];
  if (target >= last.x) return last.y;
  const tangent = slopes(curve);
  let index = 0;
  while (index < curve.length - 2 && target > curve[index + 1].x) index += 1;
  const left = curve[index];
  const right = curve[index + 1];
  const span = right.x - left.x || 1;
  const t = (target - left.x) / span;
  const t2 = t * t;
  const t3 = t2 * t;
  const value = (2 * t3 - 3 * t2 + 1) * left.y + (t3 - 2 * t2 + t) * span * tangent[index] + (-2 * t3 + 3 * t2) * right.y + (t3 - t2) * span * tangent[index + 1];
  return clamp255(value);
}

export function curveLut(points: CurvePoint[]) {
  const lut = new Uint8Array(256);
  for (let index = 0; index < 256; index += 1) lut[index] = sampleCurve(points, index);
  return lut;
}

export function applyCurves(pixels: Uint8ClampedArray, channels: CurveChannels) {
  const master = curveLut(channels.rgb);
  const red = curveLut(channels.r);
  const green = curveLut(channels.g);
  const blue = curveLut(channels.b);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = red[master[pixels[index]]];
    pixels[index + 1] = green[master[pixels[index + 1]]];
    pixels[index + 2] = blue[master[pixels[index + 2]]];
  }
  return pixels;
}

export function isIdentity(channels: CurveChannels) {
  return CHANNELS.every((channel) => channels[channel].length === 2 && channels[channel][0].x === 0 && channels[channel][0].y === 0 && channels[channel][1].x === 255 && channels[channel][1].y === 255);
}
