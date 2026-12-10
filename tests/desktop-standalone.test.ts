import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { extraResourceTargets, ensureStandalone, extractTarGz, packTarGz, pruneStandalone, runtimeStamp, shouldPrune } from "../desktop/electron/standalone-archive.mjs";
import { missingFromPack } from "../desktop/electron/scripts/check-boot-pack.mjs";

const homes: string[] = [];
afterEach(() => {
  for (const dir of homes.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tmp() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kibotai-pack-"));
  homes.push(dir);
  return dir;
}

describe("standalone pack prune", () => {
  it("drops linux engines, maps, markdown, tests, and non-win32 sharp", () => {
    expect(shouldPrune("node_modules/.prisma/client/libquery_engine-debian-openssl-3.0.x.so.node")).toBe(true);
    expect(shouldPrune("node_modules/.prisma/client/query_engine-windows.dll.node")).toBe(false);
    expect(shouldPrune("node_modules/@img/sharp-linux-x64/lib/sharp-linux-x64.node")).toBe(true);
    expect(shouldPrune("node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64.node")).toBe(false);
    expect(shouldPrune("node_modules/foo/readme.md")).toBe(true);
    expect(shouldPrune("node_modules/foo/index.js.map")).toBe(true);
    expect(shouldPrune("node_modules/foo/test/spec.js")).toBe(true);
    expect(shouldPrune("server.js")).toBe(false);
  });

  it("removes pruned files from a staged tree", () => {
    const root = tmp();
    mkdirSync(path.join(root, "node_modules/.prisma/client"), { recursive: true });
    mkdirSync(path.join(root, "node_modules/@img/sharp-linux-x64/lib"), { recursive: true });
    writeFileSync(path.join(root, "server.js"), "ok");
    writeFileSync(path.join(root, "node_modules/.prisma/client/libquery_engine-debian-openssl-3.0.x.so.node"), "linux");
    writeFileSync(path.join(root, "node_modules/.prisma/client/query_engine-windows.dll.node"), "win");
    writeFileSync(path.join(root, "node_modules/@img/sharp-linux-x64/lib/sharp-linux-x64.node"), "linux");
    writeFileSync(path.join(root, "readme.md"), "nope");
    const removed = pruneStandalone(root);
    expect(removed).toBeGreaterThan(0);
    expect(readFileSync(path.join(root, "node_modules/.prisma/client/query_engine-windows.dll.node"), "utf8")).toBe("win");
    expect(() => readFileSync(path.join(root, "node_modules/.prisma/client/libquery_engine-debian-openssl-3.0.x.so.node"))).toThrow();
  });
});

describe("standalone archive round-trip", () => {
  it("packs, extracts, and skips a second extract when the version stamp matches", async () => {
    const root = tmp();
    const stage = path.join(root, "stage");
    mkdirSync(path.join(stage, "nested"), { recursive: true });
    writeFileSync(path.join(stage, "server.js"), "console.log('ok')");
    writeFileSync(path.join(stage, "nested", "file.txt"), "linen");
    const archive = path.join(root, "standalone.tgz");
    packTarGz(stage, archive);
    const dest = path.join(root, "runtime", "standalone");
    const stamp = runtimeStamp("0.1.0", archive);
    const first = await ensureStandalone({ archive, dest, stamp });
    expect(first.extracted).toBe(true);
    expect(readFileSync(path.join(dest, "server.js"), "utf8")).toContain("ok");
    expect(readFileSync(path.join(dest, "nested", "file.txt"), "utf8")).toBe("linen");
    writeFileSync(path.join(dest, "server.js"), "mutated");
    const second = await ensureStandalone({ archive, dest, stamp });
    expect(second.extracted).toBe(false);
    expect(readFileSync(path.join(dest, "server.js"), "utf8")).toBe("mutated");
    const third = await ensureStandalone({ archive, dest, stamp: "0.1.1:1" });
    expect(third.extracted).toBe(true);
    expect(readFileSync(path.join(dest, "server.js"), "utf8")).toContain("ok");
    const counted = await extractTarGz(archive, path.join(root, "again"));
    expect(counted).toBeGreaterThanOrEqual(2);
  });
});

describe("electron extraResources", () => {
  it("ships one archive and does not copy standalone/node_modules twice", async () => {
    const pkg = JSON.parse(readFileSync(path.join(process.cwd(), "desktop/electron/package.json"), "utf8"));
    const targets = extraResourceTargets(pkg);
    expect(targets).toContain("standalone.tgz");
    expect(targets).not.toContain("standalone");
    expect(targets).not.toContain("standalone/node_modules");
    expect(pkg.build.win.target).toEqual([{ target: "nsis", arch: ["x64"] }]);
    expect(pkg.build.compression).toBe("normal");
    expect(pkg.build.nsis.differentialPackage).toBe(false);
    expect(missingFromPack()).toEqual([]);
  });
});
