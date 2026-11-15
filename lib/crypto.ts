import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

function secretKey() {
  const secret = process.env.ENCRYPTION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("ENCRYPTION_SECRET must be at least 32 characters.");
  }
  // Salt stays stable so keys saved under the previous name still decrypt.
  return scryptSync(secret, "vela-key-v1", 32);
}

/** AES-256-GCM. Output is base64(iv | tag | ciphertext). The plaintext key never leaves the server. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptSecret(payload: string): string {
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", secretKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

export function keyHint(secret: string) {
  const trimmed = secret.trim();
  return trimmed.slice(-4);
}

export function publicKeyView(input: { id: string; provider: string; label: string; hint: string; status: string; lastChecked: Date | null }) {
  return {
    id: input.id,
    provider: input.provider,
    label: input.label,
    hint: input.hint,
    status: input.status,
    lastChecked: input.lastChecked?.toISOString() ?? null,
  };
}
