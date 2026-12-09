import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
delete env.DATABASE_URL;
delete env.HOSTED;
const sql = execFileSync(
  "npx",
  ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
  { cwd: root, env, encoding: "utf8" },
);
const header = "-- Generated from prisma/schema.prisma by scripts/generate-sqlite-schema.mjs. Do not edit by hand.\n";
writeFileSync(path.join(root, "desktop/electron/schema.sql"), `${header}${sql.trim()}\n`);
console.log("Wrote desktop/electron/schema.sql");
