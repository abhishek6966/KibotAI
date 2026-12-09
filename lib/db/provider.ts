/** Prisma's provider is chosen when the client is generated. SQLite stays the local and desktop default. A postgres URL selects Neon (or any Postgres) for a hosted build. */

export function isPostgresUrl(url: string | null | undefined) {
  return typeof url === "string" && /^postgres(ql)?:\/\//i.test(url.trim());
}

export function datasourceBlock(url: string | null | undefined) {
  if (isPostgresUrl(url)) {
    return [
      "datasource db {",
      '  provider  = "postgresql"',
      '  url       = env("DATABASE_URL")',
      '  directUrl = env("DIRECT_URL")',
      "}",
    ].join("\n");
  }
  return ["datasource db {", '  provider = "sqlite"', '  url      = env("DATABASE_URL")', "}"].join("\n");
}

export function applyDatasource(schema: string, url: string | null | undefined) {
  if (!/datasource db \{[\s\S]*?\n\}/.test(schema)) throw new Error("schema.prisma is missing a datasource db block.");
  return schema.replace(/datasource db \{[\s\S]*?\n\}/, datasourceBlock(url));
}
