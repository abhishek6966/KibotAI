export type Rgba = { width: number; height: number; data: Uint8ClampedArray };

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function colorDistance(a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number) {
  return Math.abs(a[ai] - b[bi]) + Math.abs(a[ai + 1] - b[bi + 1]) + Math.abs(a[ai + 2] - b[bi + 2]);
}

export function floodSelect(
  image: Rgba,
  x: number,
  y: number,
  tolerance = 32,
): Uint8Array {
  const { width, height, data } = image;
  const sx = clamp(Math.floor(x), 0, width - 1);
  const sy = clamp(Math.floor(y), 0, height - 1);
  const mask = new Uint8Array(width * height);
  const stack = [sy * width + sx];
  mask[sy * width + sx] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const cx = i % width;
    const cy = Math.floor(i / width);
    const si = i * 4;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const ni = ny * width + nx;
      if (mask[ni]) continue;
      if (colorDistance(data, si, data, ni * 4) > tolerance * 3) continue;
      mask[ni] = 1;
      stack.push(ni);
    }
  }
  return mask;
}

export function marqueeMask(width: number, height: number, x: number, y: number, w: number, h: number) {
  const mask = new Uint8Array(width * height);
  const x0 = clamp(Math.floor(Math.min(x, x + w)), 0, width);
  const y0 = clamp(Math.floor(Math.min(y, y + h)), 0, height);
  const x1 = clamp(Math.ceil(Math.max(x, x + w)), 0, width);
  const y1 = clamp(Math.ceil(Math.max(y, y + h)), 0, height);
  for (let py = y0; py < y1; py += 1) {
    mask.fill(1, py * width + x0, py * width + x1);
  }
  return mask;
}

export function intersectMasks(a: Uint8Array, b: Uint8Array) {
  const out = new Uint8Array(Math.min(a.length, b.length));
  for (let i = 0; i < out.length; i += 1) out[i] = a[i] && b[i] ? 1 : 0;
  return out;
}

function inMask(mask: Uint8Array | null | undefined, width: number, x: number, y: number) {
  if (!mask) return true;
  return mask[y * width + x] === 1;
}

export function boxBlurRegion(image: Rgba, cx: number, cy: number, radius: number, mask?: Uint8Array | null) {
  const { width, height, data } = image;
  const r = Math.max(1, Math.round(radius));
  const x0 = clamp(Math.floor(cx - r), 0, width - 1);
  const y0 = clamp(Math.floor(cy - r), 0, height - 1);
  const x1 = clamp(Math.ceil(cx + r), 0, width - 1);
  const y1 = clamp(Math.ceil(cy + r), 0, height - 1);
  const copy = new Uint8ClampedArray(data);
  const kernel = 1;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (Math.hypot(x - cx, y - cy) > r) continue;
      if (!inMask(mask, width, x, y)) continue;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      let n = 0;
      for (let yy = y - kernel; yy <= y + kernel; yy += 1) {
        for (let xx = x - kernel; xx <= x + kernel; xx += 1) {
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
          const i = (yy * width + xx) * 4;
          sr += copy[i];
          sg += copy[i + 1];
          sb += copy[i + 2];
          sa += copy[i + 3];
          n += 1;
        }
      }
      const i = (y * width + x) * 4;
      data[i] = sr / n;
      data[i + 1] = sg / n;
      data[i + 2] = sb / n;
      data[i + 3] = sa / n;
    }
  }
}

export function sharpenRegion(image: Rgba, cx: number, cy: number, radius: number, amount = 0.55, mask?: Uint8Array | null) {
  const { width, height, data } = image;
  const r = Math.max(1, Math.round(radius));
  const x0 = clamp(Math.floor(cx - r), 0, width - 1);
  const y0 = clamp(Math.floor(cy - r), 0, height - 1);
  const x1 = clamp(Math.ceil(cx + r), 0, width - 1);
  const y1 = clamp(Math.ceil(cy + r), 0, height - 1);
  const copy = new Uint8ClampedArray(data);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (Math.hypot(x - cx, y - cy) > r) continue;
      if (!inMask(mask, width, x, y)) continue;
      const i = (y * width + x) * 4;
      const up = ((y ? y - 1 : y) * width + x) * 4;
      const dn = ((y < height - 1 ? y + 1 : y) * width + x) * 4;
      const lf = (y * width + (x ? x - 1 : x)) * 4;
      const rt = (y * width + (x < width - 1 ? x + 1 : x)) * 4;
      for (let c = 0; c < 3; c += 1) {
        const lap = copy[i + c] * 5 - copy[up + c] - copy[dn + c] - copy[lf + c] - copy[rt + c];
        data[i + c] = clamp(copy[i + c] + lap * amount, 0, 255);
      }
    }
  }
}

export function dodgeBurnRegion(
  image: Rgba,
  cx: number,
  cy: number,
  radius: number,
  mode: "dodge" | "burn",
  strength = 0.12,
  mask?: Uint8Array | null,
) {
  const { width, height, data } = image;
  const r = Math.max(1, Math.round(radius));
  for (let y = clamp(Math.floor(cy - r), 0, height - 1); y <= clamp(Math.ceil(cy + r), 0, height - 1); y += 1) {
    for (let x = clamp(Math.floor(cx - r), 0, width - 1); x <= clamp(Math.ceil(cx + r), 0, width - 1); x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      if (!inMask(mask, width, x, y)) continue;
      const falloff = 1 - d / r;
      const i = (y * width + x) * 4;
      const k = strength * falloff;
      for (let c = 0; c < 3; c += 1) {
        const v = data[i + c] / 255;
        const next = mode === "dodge" ? v + (1 - v) * k : v * (1 - k);
        data[i + c] = clamp(next * 255, 0, 255);
      }
    }
  }
}

export function cloneStamp(
  image: Rgba,
  dx: number,
  dy: number,
  sx: number,
  sy: number,
  radius: number,
  opacity = 1,
  mask?: Uint8Array | null,
) {
  const { width, height, data } = image;
  const r = Math.max(1, Math.round(radius));
  const copy = new Uint8ClampedArray(data);
  for (let y = -r; y <= r; y += 1) {
    for (let x = -r; x <= r; x += 1) {
      if (x * x + y * y > r * r) continue;
      const tx = Math.round(dx + x);
      const ty = Math.round(dy + y);
      const fx = Math.round(sx + x);
      const fy = Math.round(sy + y);
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
      if (fx < 0 || fy < 0 || fx >= width || fy >= height) continue;
      if (!inMask(mask, width, tx, ty)) continue;
      const ti = (ty * width + tx) * 4;
      const fi = (fy * width + fx) * 4;
      const a = opacity * (1 - Math.hypot(x, y) / (r + 0.01));
      data[ti] = copy[ti] * (1 - a) + copy[fi] * a;
      data[ti + 1] = copy[ti + 1] * (1 - a) + copy[fi + 1] * a;
      data[ti + 2] = copy[ti + 2] * (1 - a) + copy[fi + 2] * a;
      data[ti + 3] = Math.max(copy[ti + 3], copy[fi + 3] * a);
    }
  }
}

export function healStamp(
  image: Rgba,
  dx: number,
  dy: number,
  sx: number,
  sy: number,
  radius: number,
  mask?: Uint8Array | null,
) {
  cloneStamp(image, dx, dy, sx, sy, radius, 0.72, mask);
  boxBlurRegion(image, dx, dy, Math.max(1, radius * 0.45), mask);
}

export function smudgeStamp(
  image: Rgba,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  radius: number,
  strength = 0.45,
  mask?: Uint8Array | null,
) {
  cloneStamp(image, toX, toY, fromX, fromY, radius, strength, mask);
}

export function flipHorizontal(image: Rgba): Rgba {
  const { width, height, data } = image;
  const next = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = (y * width + (width - 1 - x)) * 4;
      next.set(data.subarray(from, from + 4), to);
    }
  }
  return { width, height, data: next };
}

export function flipVertical(image: Rgba): Rgba {
  const { width, height, data } = image;
  const next = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y += 1) {
    const from = y * width * 4;
    const to = (height - 1 - y) * width * 4;
    next.set(data.subarray(from, from + width * 4), to);
  }
  return { width, height, data: next };
}

export function bicubicUpscale(image: Rgba, factor: 2 | 4): Rgba {
  const width = image.width * factor;
  const height = image.height * factor;
  const data = new Uint8ClampedArray(width * height * 4);
  const cubic = (t: number) => {
    const a = -0.5;
    const x = Math.abs(t);
    if (x < 1) return (a + 2) * x * x * x - (a + 3) * x * x + 1;
    if (x < 2) return a * x * x * x - 5 * a * x * x + 8 * a * x - 4 * a;
    return 0;
  };
  const sample = (x: number, y: number, c: number) => {
    const xx = clamp(x, 0, image.width - 1);
    const yy = clamp(y, 0, image.height - 1);
    return image.data[(yy * image.width + xx) * 4 + c];
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const gx = x / factor;
      const gy = y / factor;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = gx - ix;
      const fy = gy - iy;
      const dest = (y * width + x) * 4;
      for (let c = 0; c < 4; c += 1) {
        let acc = 0;
        let wsum = 0;
        for (let m = -1; m <= 2; m += 1) {
          for (let n = -1; n <= 2; n += 1) {
            const w = cubic(n - fx) * cubic(m - fy);
            acc += sample(ix + n, iy + m, c) * w;
            wsum += w;
          }
        }
        data[dest + c] = clamp(acc / (wsum || 1), 0, 255);
      }
    }
  }
  return { width, height, data };
}

export function cropRect(image: Rgba, left: number, top: number, width: number, height: number): Rgba {
  const w = clamp(Math.round(width), 1, image.width);
  const h = clamp(Math.round(height), 1, image.height);
  const x0 = clamp(Math.round(left), 0, image.width - w);
  const y0 = clamp(Math.round(top), 0, image.height - h);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const from = ((y0 + y) * image.width + x0) * 4;
    data.set(image.data.subarray(from, from + w * 4), y * w * 4);
  }
  return { width: w, height: h, data };
}

export function mapCanvasPoint(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  bitmapWidth: number,
  bitmapHeight: number,
) {
  const width = rect.width || 1;
  const height = rect.height || 1;
  return {
    x: clamp(((clientX - rect.left) / width) * bitmapWidth, 0, bitmapWidth),
    y: clamp(((clientY - rect.top) / height) * bitmapHeight, 0, bitmapHeight),
  };
}

export const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;

export function nextZoom(current: number, direction: 1 | -1) {
  if (direction > 0) return ZOOM_STEPS.find((step) => step > current + 0.001) ?? 4;
  return [...ZOOM_STEPS].reverse().find((step) => step < current - 0.001) ?? 0.25;
}

export function fitZoom(bitmapWidth: number, bitmapHeight: number, viewWidth: number, viewHeight: number) {
  const pad = 48;
  const zx = (viewWidth - pad) / Math.max(1, bitmapWidth);
  const zy = (viewHeight - pad) / Math.max(1, bitmapHeight);
  return clamp(Math.min(zx, zy), 0.25, 4);
}
