import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

const BOOT = ["main.js", "preload.js", "prepare-data.mjs", "migrate-sqlite.mjs", "logic.mjs", "host-server.mjs"];

const LOCAL = /(?:import\s*\(\s*|from\s+)['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]/g;

export function bootImports() {
  const files = new Set(BOOT);
  for (const name of BOOT) {
    const text = readFileSync(path.join(root, name), "utf8");
    for (const match of text.matchAll(LOCAL)) {
      const spec = match[1] || match[2];
      if (!spec) continue;
      const resolved = path.normalize(path.join(path.dirname(name), spec)).replaceAll("\\", "/");
      files.add(resolved.endsWith(".mjs") || resolved.endsWith(".js") ? resolved : `${resolved}.mjs`);
    }
  }
  files.add("offline.html");
  files.add("schema.sql");
  files.add("build/icon.png");
  return [...files].sort();
}

export function packLists() {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const files = new Set(pkg.build.files.map((item) => item.replaceAll("\\", "/")));
  const resources = new Set(pkg.build.extraResources.map((item) => (typeof item === "string" ? item : item.to).replaceAll("\\", "/")));
  return { files, resources };
}

export function missingFromPack() {
  const { files, resources } = packLists();
  const missing = [];
  for (const file of bootImports()) {
    const packed = files.has(file) || resources.has(file) || resources.has(path.basename(file));
    if (!packed) missing.push(file);
  }
  if (!resources.has("helper.mjs") || !resources.has("policy.mjs")) missing.push("extraResources helper.mjs/policy.mjs");
  if (!resources.has("standalone.tgz")) missing.push("extraResources standalone.tgz");
  if ([...resources].some((item) => item === "standalone" || item.startsWith("standalone/"))) {
    missing.push("loose standalone extraResources (ship one archive)");
  }
  return missing;
}

export async function missingFromAsar(asarFile) {
  const asar = require("@electron/asar");
  const listed = new Set(asar.listPackage(asarFile).map((item) => item.replace(/^\//, "").replaceAll("\\", "/")));
  const missing = [];
  for (const file of bootImports()) {
    if (!listed.has(file)) missing.push(file);
  }
  return { listed, missing };
}

const asarArg = process.argv.indexOf("--asar");
if (asarArg !== -1) {
  const asarFile = process.argv[asarArg + 1];
  const { missing } = await missingFromAsar(asarFile);
  if (missing.length) {
    console.error("Boot files missing from asar:\n" + missing.map((item) => `  ${item}`).join("\n"));
    process.exit(1);
  }
  console.log(`asar boot check ok (${bootImports().length} files)`);
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const missing = missingFromPack();
  if (missing.length) {
    console.error("Boot files missing from electron-builder files/extraResources:\n" + missing.map((item) => `  ${item}`).join("\n"));
    process.exit(1);
  }
  console.log("pack list boot check ok");
}
