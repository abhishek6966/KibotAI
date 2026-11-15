import { existsSync } from "node:fs";
import path from "node:path";

export const CHAT_SHORTCUT = "CommandOrControl+Alt+K";

const SETTINGS = new Set(["profile", "keys", "models", "usage", "appearance", "skills", "permissions", "connectors", "desktop"]);

export function dataDir(env = process.env, platform = process.platform) {
  if (env.KIBOTAI_DATA_DIR) return env.KIBOTAI_DATA_DIR;
  if (platform === "win32") return path.join(env.APPDATA || path.join("C:\\Users\\Default", "AppData", "Roaming"), "KibotAI");
  if (platform === "darwin") return path.join(env.HOME || "/", "Library", "Application Support", "KibotAI");
  const base = env.XDG_DATA_HOME || path.join(env.HOME || "/", ".local", "share");
  return path.join(base, "KibotAI");
}

export function sqliteUrl(dir) {
  return `file:${path.join(dir, "kibotai.db").replace(/\\/g, "/")}`;
}

export function routeFromProtocol(raw) {
  let url;
  try {
    url = new URL(String(raw));
  } catch {
    return null;
  }
  if (url.protocol !== "kibotai:") return null;
  if (String(raw).includes("..")) return null;
  if (url.username || url.password) return null;
  const parts = [url.hostname, ...url.pathname.split("/").filter(Boolean)].map((part) => part.toLowerCase()).filter(Boolean);
  if (parts.some((part) => part === "." || part === ".." || part.includes("\\"))) return null;
  if (!parts.length || parts[0] === "chat" || parts[0] === "home") return "/home";
  if (parts[0] === "assistant") return "/assistant";
  if (parts[0] === "experts") return "/experts";
  if (parts[0] === "projects") return "/projects";
  if (parts[0] === "settings") {
    const tab = parts[1] || "profile";
    return SETTINGS.has(tab) ? `/settings/${tab}` : "/settings/profile";
  }
  return null;
}

export function chromeCandidates(platform = process.platform) {
  if (platform === "win32") {
    return [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    ];
  }
  if (platform === "darwin") return ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
  return ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/local/bin/google-chrome"];
}

/** @param {(file: string) => boolean} [exists] */
export function chromeLaunchPlan(url, platform = process.platform, exists = existsSync) {
  let parsed;
  try {
    parsed = new URL(String(url));
  } catch {
    return { error: "That address is not a URL." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { error: "Chrome opens http and https pages only." };
  const bin = chromeCandidates(platform).find((item) => exists(item));
  if (!bin) return { error: "Google Chrome is not installed in the usual place." };
  return { bin, args: ["--new-window", parsed.href] };
}

export function readDesktopSettings(raw) {
  try {
    const parsed = JSON.parse(raw || "{}");
    return { launchAtStartup: parsed.launchAtStartup === true };
  } catch {
    return { launchAtStartup: false };
  }
}

export function crashLine(error) {
  const text = error instanceof Error ? error.stack || error.message : String(error);
  return `${new Date().toISOString()}\t${text.replace(/\r?\n/g, "\n\t")}\n`;
}

export function ensureSecrets(current, randomBytes) {
  const next = { ...current };
  if (!next.authSecret || String(next.authSecret).length < 32) next.authSecret = randomBytes(32).toString("hex");
  if (!next.encryptionSecret || String(next.encryptionSecret).length < 32) next.encryptionSecret = randomBytes(32).toString("hex");
  return next;
}
