import { cropRect, type Rgba } from "@/lib/image/ops";

/** Pollinations often stamps a small mark in the bottom-right even when nologo is set. */
export function watermarkRegionLikely(image: Rgba) {
  const { width, height, data } = image;
  if (width < 80 || height < 80) return false;
  const x0 = Math.floor(width * 0.72);
  const y0 = Math.floor(height * 0.9);
  let bright = 0;
  let edge = 0;
  let n = 0;
  for (let y = y0; y < height; y += 1) {
    for (let x = x0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const lum = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      if (lum > 170) bright += 1;
      if (x + 1 < width) {
        const j = (y * width + x + 1) * 4;
        const lum2 = data[j] * 0.3 + data[j + 1] * 0.59 + data[j + 2] * 0.11;
        if (Math.abs(lum - lum2) > 40) edge += 1;
      }
      n += 1;
    }
  }
  if (!n) return false;
  return bright / n > 0.08 && edge / n > 0.05;
}

export function cropCornerWatermark(image: Rgba): Rgba {
  const cutX = Math.max(8, Math.round(image.width * 0.08));
  const cutY = Math.max(8, Math.round(image.height * 0.055));
  return cropRect(image, 0, 0, image.width - cutX, image.height - cutY);
}
