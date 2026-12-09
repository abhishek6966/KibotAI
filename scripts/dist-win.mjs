import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const env = { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" };

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(path.join(root, "node_modules"))) run("npm", ["install"]);
if (!existsSync(path.join(root, "desktop", "electron", "node_modules"))) run("npm", ["install"], path.join(root, "desktop", "electron"));
run("npm", ["run", "build"]);
run("npx", ["electron-builder", "--win", "nsis", "portable", "--publish", "never"], path.join(root, "desktop", "electron"));

const dist = path.join(root, "desktop", "electron", "dist");
const out = process.env.KIBOTAI_ARTIFACT_DIR || "/opt/cursor/artifacts";
if (existsSync(dist)) {
  try {
    mkdirSync(out, { recursive: true });
    for (const name of readdirSync(dist)) {
      if (!name.endsWith(".exe")) continue;
      const from = path.join(dist, name);
      if (!statSync(from).isFile()) continue;
      const safe = name.replace(/\s+/g, "-");
      cpSync(from, path.join(out, safe));
      console.log(`artifact ${path.join(out, safe)} ${statSync(from).size} bytes`);
    }
  } catch (error) {
    console.warn(`Installers are in ${dist}. Copying them to ${out} failed: ${error instanceof Error ? error.message : error}`);
  }
}
