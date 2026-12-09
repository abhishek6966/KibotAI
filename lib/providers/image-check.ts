export function sniffImage(bytes: Uint8Array | Buffer): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}

export function refineImagePrompt(prompt: string, attempt: number) {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (attempt <= 0) return clean;
  return `A clear, well-composed image, correct aspect ratio, no text artifacts. ${clean}`.slice(0, 4000);
}

export function shouldRetryImage(ok: boolean, attempt: number, max = 2) {
  return !ok && attempt + 1 < max;
}

export const IMAGE_STEPS = ["Reading the prompt", "Calling the image model", "Checking the file", "Saving to your library"] as const;
