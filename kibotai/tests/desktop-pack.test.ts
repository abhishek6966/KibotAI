import { describe, expect, it } from "vitest";
import { bootImports, missingFromPack } from "../desktop/electron/scripts/check-boot-pack.mjs";

describe("desktop boot packaging", () => {
  it("packs every file the boot chain imports", () => {
    expect(bootImports()).toContain("migrate-sqlite.mjs");
    expect(bootImports()).toContain("prepare-data.mjs");
    expect(bootImports()).toContain("schema.sql");
    expect(missingFromPack()).toEqual([]);
  });
});