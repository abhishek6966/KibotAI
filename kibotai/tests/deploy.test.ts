import { describe, expect, it } from "vitest";
import { applyDatasource, isPostgresUrl } from "@/lib/db/provider";
import { createLimiter } from "@/lib/auth/rate-limit";
import { blocksLocalShell, hostedSecretProblems, mediaBackend, signupEnabled } from "@/lib/runtime/hosted";

const sqliteSchema = `generator client {\n  provider = "prisma-client-js"\n}\n\ndatasource db {\n  provider = "sqlite"\n  url      = env("DATABASE_URL")\n}\n\nmodel User {\n  id String @id\n}\n`;

describe("hosted deploy selection", () => {
  it("keeps sqlite for file URLs and switches the schema for Postgres", () => {
    expect(isPostgresUrl("file:../data/kibotai.db")).toBe(false);
    expect(isPostgresUrl("postgresql://user:pass@ep-pooler.neon.tech/kibotai")).toBe(true);
    expect(applyDatasource(sqliteSchema, "file:../data/kibotai.db")).toContain('provider = "sqlite"');
    const postgres = applyDatasource(sqliteSchema, "postgresql://user:pass@ep.neon.tech/kibotai");
    expect(postgres).toContain('provider  = "postgresql"');
    expect(postgres).toContain('directUrl = env("DIRECT_URL")');
    expect(postgres).toContain("model User");
  });

  it("stores media in the database on a hosted deploy and on disk locally", () => {
    expect(mediaBackend({})).toBe("disk");
    expect(mediaBackend({ HOSTED: "true" })).toBe("db");
    expect(mediaBackend({
      HOSTED: "true",
      S3_BUCKET: "kibotai",
      S3_ENDPOINT: "https://example.r2.cloudflarestorage.com",
      S3_ACCESS_KEY_ID: "key",
      S3_SECRET_ACCESS_KEY: "secret",
    })).toBe("s3");
  });

  it("closes signup, blocks the shell, and refuses the default demo password when hosted", () => {
    expect(signupEnabled({})).toBe(true);
    expect(signupEnabled({ HOSTED: "true" })).toBe(false);
    expect(signupEnabled({ HOSTED: "true", SIGNUP_ENABLED: "true" })).toBe(true);
    expect(blocksLocalShell({ HOSTED: "true" })).toBe(true);
    expect(blocksLocalShell({})).toBe(false);
    const problems = hostedSecretProblems({
      HOSTED: "true",
      AUTH_SECRET: "short",
      ENCRYPTION_SECRET: "also-short",
      DATABASE_URL: "file:./dev.db",
      DEMO_PASSWORD: "kibotai-demo",
    });
    expect(problems.join(" ")).toMatch(/AUTH_SECRET/);
    expect(problems.join(" ")).toMatch(/Postgres/);
    expect(problems.join(" ")).toMatch(/DEMO_PASSWORD/);
    expect(hostedSecretProblems({})).toEqual([]);
  });

  it("stops accepting auth attempts after the window fills", () => {
    const allow = createLimiter(2, 1000);
    expect(allow("login:1", 0)).toBe(true);
    expect(allow("login:1", 10)).toBe(true);
    expect(allow("login:1", 20)).toBe(false);
    expect(allow("login:2", 20)).toBe(true);
    expect(allow("login:1", 2000)).toBe(true);
  });
});
