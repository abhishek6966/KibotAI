import type { FetchLike } from "@/lib/providers/types";

const UA = "KibotAIResearch/0.1 (+https://kibotai.app)";

export function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

export function extractReadable(html: string) {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const title = decodeEntities((cleaned.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const article = cleaned.match(/<article[\s\S]*?<\/article>/i)?.[0] || cleaned.match(/<main[\s\S]*?<\/main>/i)?.[0] || cleaned;
  const text = decodeEntities(article.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return { title, text };
}

export function canonicalUrl(raw: string) {
  try {
    const url = new URL(raw);
    url.hash = "";
    if (url.searchParams.has("utm_source")) {
      for (const key of [...url.searchParams.keys()]) if (key.startsWith("utm_")) url.searchParams.delete(key);
    }
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return `${url.protocol}//${host}${path}${url.search}`;
  } catch {
    return raw;
  }
}

export async function readPage(url: string, fetchImpl: FetchLike, signal?: AbortSignal): Promise<{ url: string; title: string; text: string }> {
  const href = canonicalUrl(url);
  const direct = await tryFetch(href, fetchImpl, signal);
  if (direct.text.length > 280) return { url: href, ...direct };
  const viaJina = await tryFetch(`https://r.jina.ai/${href}`, fetchImpl, signal, { Accept: "text/plain" });
  if (viaJina.text.length > direct.text.length) {
    const title = viaJina.text.split("\n").find((line) => line.trim())?.slice(0, 140) || viaJina.title;
    return { url: href, title, text: viaJina.text };
  }
  return { url: href, title: direct.title || href, text: direct.text };
}

async function tryFetch(url: string, fetchImpl: FetchLike, signal?: AbortSignal, extra: Record<string, string> = {}) {
  try {
    const response = await fetchImpl(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,text/plain,application/json", ...extra },
      signal: signal ?? AbortSignal.timeout(10000),
      redirect: "follow",
    });
    if (!response.ok) return { title: "", text: "" };
    const body = await response.text();
    if (/^\s*[<{]/.test(body)) return extractReadable(body);
    return { title: "", text: body.replace(/\s+/g, " ").trim() };
  } catch {
    return { title: "", text: "" };
  }
}
