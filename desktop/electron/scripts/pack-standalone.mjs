import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { packStandalone } from "../standalone-archive.mjs";

const electronRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(electronRoot, "../..");
const pkg = JSON.parse(readFileSync(path.join(electronRoot, "package.json"), "utf8"));

const result = await packStandalone({
  repoRoot,
  archive: path.join(electronRoot, "build", "standalone.tgz"),
  meta: path.join(electronRoot, "build", "standalone.meta.json"),
  version: pkg.version,
  platform: "win32",
});

console.log(
  `packed standalone: ${result.files} files, ${result.bytes} bytes, pruned ${result.pruned}, archive ${result.archiveBytes} bytes`,
);
