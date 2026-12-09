import { deflateSync } from "node:zlib";

/** Small RGBA helpers. Used when a provider has no edit endpoint. */

export function decodeRgba(width: number, height: number, fill: [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill[0];
    data[i + 1] = fill[1];
    data[i + 2] = fill[2];
    data[i + 3] = fill[3];
  }
  return { width, height, data };
}

export function removeNearBackground(image: { width: number; height: number; data: Uint8ClampedArray }, tolerance = 28) {
  const { width, height, data } = image;
  const next = new Uint8ClampedArray(data);
  const corners = [0, (width - 1) * 4, (height - 1) * width * 4, ((height * width) - 1) * 4];
  const bg = corners.map((index) => [data[index], data[index + 1], data[index + 2]]);
  for (let i = 0; i < next.length; i += 4) {
    const close = bg.some((color) => Math.abs(next[i] - color[0]) + Math.abs(next[i + 1] - color[1]) + Math.abs(next[i + 2] - color[2]) <= tolerance * 3);
    if (close) next[i + 3] = 0;
  }
  return { width, height, data: next };
}

export function upscaleNearest(image: { width: number; height: number; data: Uint8ClampedArray }, factor = 2) {
  const width = image.width * factor;
  const height = image.height * factor;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sx = Math.floor(x / factor);
      const sy = Math.floor(y / factor);
      const from = (sy * image.width + sx) * 4;
      const to = (y * width + x) * 4;
      data.set(image.data.subarray(from, from + 4), to);
    }
  }
  return { width, height, data };
}

export function applyMask(image: { width: number; height: number; data: Uint8ClampedArray }, mask: Uint8ClampedArray, fill: [number, number, number, number]) {
  const data = new Uint8ClampedArray(image.data);
  for (let i = 0; i < mask.length && i * 4 < data.length; i += 1) {
    if (mask[i] > 128) {
      data[i * 4] = fill[0];
      data[i * 4 + 1] = fill[1];
      data[i * 4 + 2] = fill[2];
      data[i * 4 + 3] = fill[3];
    }
  }
  return { width: image.width, height: image.height, data };
}

export function outpaint(image: { width: number; height: number; data: Uint8ClampedArray }, extra = 1) {
  const width = image.width + extra * 2;
  const height = image.height + extra * 2;
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  for (let y = 0; y < image.height; y += 1) {
    const from = y * image.width * 4;
    const to = ((y + extra) * width + extra) * 4;
    data.set(image.data.subarray(from, from + image.width * 4), to);
  }
  return { width, height, data };
}

export function encodePng(image: { width: number; height: number; data: Uint8ClampedArray }) {
  const { width, height, data } = image;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, row + 1);
  }
  const compressed = deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", compressed), chunk("IEND", Buffer.alloc(0))]);
}

function chunk(type: string, data: Buffer) {
  const { crc32 } = crc();
  const body = Buffer.concat([Buffer.from(type), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body) >>> 0, 0);
  return Buffer.concat([head, body, tail]);
}

function crc() {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  return {
    crc32(buf: Buffer) {
      let c = 0xffffffff;
      for (const byte of buf) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    },
  };
}
