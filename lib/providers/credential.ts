export type StoredCredential = {
  key: string;
  baseUrl?: string;
  region?: string;
  secret?: string;
};

/** Plain keys stay plain. Extra fields are wrapped so older keys still decrypt. */
export function packCredential(input: StoredCredential) {
  if (!input.baseUrl && !input.region && !input.secret) return input.key;
  return JSON.stringify({ v: 1, key: input.key, baseUrl: input.baseUrl, region: input.region, secret: input.secret });
}

export function unpackCredential(raw: string): StoredCredential {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { v?: number; key?: string; baseUrl?: string; region?: string; secret?: string };
      if (parsed.v === 1 && typeof parsed.key === "string") {
        return { key: parsed.key, baseUrl: parsed.baseUrl, region: parsed.region, secret: parsed.secret };
      }
    } catch {
      /* a service-account JSON is the key itself */
    }
  }
  return { key: trimmed };
}
