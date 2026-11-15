import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function jsonParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export function formatTokens(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    const v = n / 1_000_000;
    const text = v >= 10 ? v.toFixed(0) : v.toFixed(1);
    return `${text.replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000) return `${Math.round(n / 1000)}K`;
  return String(Math.round(n));
}

export function estimateTokens(text: string) {
  return Math.max(1, Math.round(text.length / 4));
}

export function videoTokenEstimate(seconds: number, quality: string, audio: boolean) {
  const base = quality === "720P" ? 220_000 : 150_000;
  const scaled = Math.round((Math.max(seconds, 1) / 5) * base * (audio ? 1.15 : 1));
  return scaled;
}

export function slugify(input: string) {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "site";
}

export function dayGroup(iso: string, now = new Date()) {
  const date = new Date(iso);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const yesterday = new Date(start);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date >= start) return "Today";
  if (date >= yesterday) return "Yesterday";
  return "Earlier";
}

export function formatWhen(iso: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function uid() {
  return crypto.randomUUID();
}
