import { spawnSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DEV_PACKAGES = new Set(["typescript", "eslint", "prettier", "vitest", "playwright", "@playwright/test", "tailwindcss", "@types/node", "@types/react"]);
const DROP_DIR = /^(test|tests|__tests__|docs|example|examples|coverage|\.github)$/i;
const DROP_FILE = /\.(map|md)$/i;
const LINUX_OR_MAC_NATIVE =
  /(^|[/\\])(sharp-(linux|darwin|wasm32)|sharp-libvips-(linux|darwin)|onnxruntime-node[/\\]bin[/\\](linux|darwin)|@img[/\\]sharp-(linux|darwin|wasm32))/i;

export function shouldPrune(rel, platform = "win32") {
  const normalized = rel.replaceAll("\\", "/");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.some((part) => DROP_DIR.test(part))) return true;
  const base = parts.at(-1) || "";
  if (DROP_FILE.test(base) || /^readme/i.test(base) || /^changelog/i.test(base)) return true;
  if (parts.includes("node_modules") && parts.length >= 2) {
    const pkg = parts[parts.indexOf("node_modules") + 1];
    if (pkg && DEV_PACKAGES.has(pkg)) return true;
  }
  if (platform === "win32") {
    if (LINUX_OR_MAC_NATIVE.test(normalized)) return true;
    if (/\.so\.node$/.test(normalized) || /\.dylib$/.test(normalized)) return true;
    if (/libquery_engine-(?!windows)/.test(base) && !/windows/i.test(base)) return true;
    if (/schema-engine-(debian|darwin|linux|rhel|musl)/.test(base)) return true;
    if (/query_engine-(debian|darwin|linux|rhel|musl)/.test(base)) return true;
  }
  return false;
}

export function listFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(full);
    }
  };
  if (existsSync(root)) walk(root);
  return out;
}

export function pruneStandalone(root, platform = "win32") {
  let removed = 0;
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full);
      if (shouldPrune(rel, platform)) {
        rmSync(full, { recursive: true, force: true });
        removed += 1;
        continue;
      }
      if (entry.isDirectory()) walk(full);
    }
  };
  walk(root);
  return removed;
}

function copyTree(from, to) {
  if (!existsSync(from)) return;
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true, force: true });
}

export function stageStandalone({ repoRoot, stage, version, platform = "win32" }) {
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(stage, { recursive: true });
  const standalone = path.join(repoRoot, ".next", "standalone");
  if (!existsSync(path.join(standalone, "server.js"))) {
    throw new Error("Missing .next/standalone/server.js. Run npm run build first.");
  }
  copyTree(standalone, stage);
  copyTree(path.join(repoRoot, ".next", "static"), path.join(stage, ".next", "static"));
  copyTree(path.join(repoRoot, "public"), path.join(stage, "public"));
  const pruned = pruneStandalone(stage, platform);
  writeFileSync(path.join(stage, "KIBOTAI_VERSION"), String(version));
  const files = listFiles(stage);
  const bytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
  return { files: files.length, bytes, pruned };
}

export function packTarGz(stage, archive) {
  mkdirSync(path.dirname(archive), { recursive: true });
  if (existsSync(archive)) rmSync(archive);
  const result = spawnSync("tar", ["-czf", archive, "-C", stage, "."], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "tar -czf failed");
  }
  return statSync(archive).size;
}

export async function packStandalone({ repoRoot, archive, meta, version = "0.1.0", platform = "win32" }) {
  const stage = path.join(path.dirname(archive), ".standalone-stage");
  try {
    const stats = stageStandalone({ repoRoot, stage, version, platform });
    const archiveBytes = packTarGz(stage, archive);
    const payload = { version, files: stats.files, bytes: stats.bytes, pruned: stats.pruned, archiveBytes };
    writeFileSync(meta, JSON.stringify(payload, null, 2));
    return payload;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

function safeDest(root, rel) {
  const cleaned = rel.replace(/^\.\/+/, "").replaceAll("\\", "/");
  if (!cleaned || cleaned === ".") return path.resolve(root);
  const resolved = path.resolve(root, cleaned);
  const base = path.resolve(root) + path.sep;
  if (resolved !== path.resolve(root) && !resolved.startsWith(base)) {
    throw new Error(`Refusing to extract ${rel}`);
  }
  return resolved;
}

function parseOctal(buf) {
  const text = buf.toString("utf8").replace(/\0.*$/, "").trim();
  if (!text) return 0;
  return Number.parseInt(text, 8) || 0;
}

function headerName(header, prefix) {
  const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
  const pre = prefix ? header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "") : "";
  return pre ? `${pre}/${name}` : name;
}

export async function extractTarGz(archive, dest, onProgress) {
  mkdirSync(dest, { recursive: true });
  const gunzip = zlib.createGunzip();
  const input = createReadStream(archive);
  let leftover = Buffer.alloc(0);
  let pendingName = "";
  let files = 0;
  let skip = 0;
  let writing = null;
  let remain = 0;
  let pad = 0;

  const handleHeader = (header) => {
    if (header.every((byte) => byte === 0)) return "eof";
    const size = parseOctal(header.subarray(124, 136));
    const type = String.fromCharCode(header[156] || 48);
    const name = pendingName || headerName(header, header.toString("utf8", 257, 262).startsWith("ustar"));
    pendingName = "";
    const padded = Math.ceil(size / 512) * 512;
    if (type === "L" || type === "K") {
      skip = 0;
      remain = size;
      pad = padded - size;
      writing = { kind: "longname", chunks: [], remain, pad };
      return "data";
    }
    if (type === "5" || type === "D") {
      mkdirSync(safeDest(dest, name || "."), { recursive: true });
      skip = padded;
      return "skip";
    }
    if (type === "x" || type === "g") {
      remain = size;
      pad = padded - size;
      writing = { kind: "pax", chunks: [], remain, pad };
      return "data";
    }
    if (type === "0" || type === "\0" || type === "") {
      const file = safeDest(dest, name);
      mkdirSync(path.dirname(file), { recursive: true });
      remain = size;
      pad = padded - size;
      writing = { kind: "file", dest: file, chunks: [], remain, pad };
      if (remain === 0) {
        writeFileSync(file, Buffer.alloc(0));
        files += 1;
        onProgress?.(files);
        writing = null;
        skip = pad;
        return "skip";
      }
      return "data";
    }
    skip = padded;
    return "skip";
  };

  const feed = (chunk) => {
    leftover = leftover.length ? Buffer.concat([leftover, chunk]) : chunk;
    while (leftover.length) {
      if (skip > 0) {
        const n = Math.min(skip, leftover.length);
        leftover = leftover.subarray(n);
        skip -= n;
        continue;
      }
      if (writing) {
        const n = Math.min(writing.remain, leftover.length);
        const slice = leftover.subarray(0, n);
        leftover = leftover.subarray(n);
        writing.remain -= n;
        writing.chunks.push(slice);
        if (writing.remain === 0) {
          if (writing.pad) skip = writing.pad;
          if (writing.kind === "file") {
            writeFileSync(writing.dest, Buffer.concat(writing.chunks));
            files += 1;
            onProgress?.(files);
          } else if (writing.kind === "longname") {
            pendingName = Buffer.concat(writing.chunks).toString("utf8").replace(/\0.*$/, "");
          } else if (writing.kind === "pax") {
            const text = Buffer.concat(writing.chunks).toString("utf8");
            const match = text.match(/(?:^|\n)\d+\s+path=([^\n]+)/) || text.match(/\bpath=([^\n]+)/);
            if (match) pendingName = match[1].trim();
          }
          writing = null;
        }
        continue;
      }
      if (leftover.length < 512) break;
      const header = leftover.subarray(0, 512);
      leftover = leftover.subarray(512);
      const state = handleHeader(header);
      if (state === "eof") return true;
    }
    return false;
  };

  input.pipe(gunzip);
  for await (const chunk of gunzip) {
    if (feed(chunk)) break;
  }
  return files;
}

export function runtimeStamp(version, archive) {
  const st = statSync(archive);
  return `${version}:${st.size}`;
}

export async function ensureStandalone({ archive, dest, stamp, onProgress }) {
  const stampFile = path.join(path.dirname(dest), "VERSION");
  mkdirSync(path.dirname(dest), { recursive: true });
  let current = "";
  try {
    current = readFileSync(stampFile, "utf8").trim();
  } catch {
    current = "";
  }
  if (current === stamp && existsSync(path.join(dest, "server.js"))) {
    return { extracted: false, dest };
  }
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  await extractTarGz(archive, dest, onProgress);
  writeFileSync(stampFile, stamp);
  if (!existsSync(path.join(dest, "server.js"))) {
    throw new Error("Unpacked server is missing server.js.");
  }
  return { extracted: true, dest };
}

export function extraResourceTargets(pkg) {
  return (pkg.build?.extraResources || []).map((item) => (typeof item === "string" ? item : item.to));
}
