import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemaPath = join(root, "prisma", "schema.prisma");

function isPostgres(url) {
  return typeof url === "string" && /^postgres(ql)?:\/\//i.test(url.trim());
}

function block(url) {
  if (isPostgres(url)) {
    return ['datasource db {', '  provider  = "postgresql"', '  url       = env("DATABASE_URL")', '  directUrl = env("DIRECT_URL")', "}"].join("\n");
  }
  return ['datasource db {', '  provider = "sqlite"', '  url      = env("DATABASE_URL")', "}"].join("\n");
}

const url = process.env.DATABASE_URL || "";
const current = readFileSync(schemaPath, "utf8");
if (!/datasource db \{[\s\S]*?\n\}/.test(current)) {
  console.error("schema.prisma is missing a datasource db block.");
  process.exit(1);
}
const next = current.replace(/datasource db \{[\s\S]*?\n\}/, block(url));
if (next !== current) {
  writeFileSync(schemaPath, next);
  console.log(`Prisma provider set to ${isPostgres(url) ? "postgresql" : "sqlite"}.`);
} else {
  console.log(`Prisma provider already ${isPostgres(url) ? "postgresql" : "sqlite"}.`);
}
