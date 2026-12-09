/** Crop a Pollinations-style mark from the bottom-right if the corner looks stamped. */

export async function stripCornerWatermark(bytes: Buffer): Promise<Buffer> {
  try {
    const sharp = (await import("sharp")).default;
    const image = sharp(bytes);
    const meta = await image.metadata();
    const width = meta.width || 0;
    const height = meta.height || 0;
    if (width < 96 || height < 96) return bytes;
    const corner = await image
      .clone()
      .extract({
        left: Math.max(0, width - Math.round(width * 0.32)),
        top: Math.max(0, height - Math.round(height * 0.14)),
        width: Math.round(width * 0.32),
        height: Math.round(height * 0.14),
      })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixels = corner.data;
    let bright = 0;
    let edge = 0;
    for (let i = 0; i < pixels.length; i += 1) {
      if (pixels[i] > 165) bright += 1;
      if (i + 1 < pixels.length && Math.abs(pixels[i] - pixels[i + 1]) > 36) edge += 1;
    }
    const n = pixels.length || 1;
    if (bright / n < 0.045 || edge / n < 0.03) return bytes;
    const cutX = Math.max(10, Math.round(width * 0.1));
    const cutY = Math.max(10, Math.round(height * 0.07));
    const cropped = await sharp(bytes)
      .extract({ left: 0, top: 0, width: width - cutX, height: height - cutY })
      .toBuffer();
    return Buffer.from(cropped) as unknown as Buffer;
  } catch {
    return bytes;
  }
}
