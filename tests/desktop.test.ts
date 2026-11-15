import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { embeddedAction } from "../desktop/helper.mjs";
import { CHAT_SHORTCUT, chromeLaunchPlan, crashLine, dataDir, ensureSecrets, readDesktopSettings, routeFromProtocol, sqliteUrl } from "../desktop/electron/logic.mjs";
import { demoEmail, ensureDatabase } from "../desktop/electron/prepare-data.mjs";
import { startHost } from "../desktop/electron/host-server.mjs";

const homes: string[] = [];

function home() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kibotai-desktop-"));
  homes.push(dir);
  process.env.KIBOTAI_HELPER_HOME = path.join(dir, "helper");
  return dir;
}

afterEach(() => {
  for (const dir of homes.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("desktop host", () => {
  it("routes kibotai links onto known pages and drops anything else", () => {
    expect(routeFromProtocol("kibotai://chat")).toBe("/home");
    expect(routeFromProtocol("kibotai://settings/connectors")).toBe("/settings/connectors");
    expect(routeFromProtocol("kibotai://settings/nope")).toBe("/settings/profile");
    expect(routeFromProtocol("https://example.com")).toBeNull();
    expect(routeFromProtocol("kibotai://settings/../etc")).toBeNull();
    expect(CHAT_SHORTCUT).toBe("CommandOrControl+Alt+K");
  });

  it("keeps the database under the per-user data directory", () => {
    expect(dataDir({ APPDATA: "C:\\Users\\maya\\AppData\\Roaming" } as unknown as NodeJS.ProcessEnv, "win32")).toBe(path.join("C:\\Users\\maya\\AppData\\Roaming", "KibotAI"));
    expect(sqliteUrl("/data/KibotAI")).toBe("file:/data/KibotAI/kibotai.db");
    expect(readDesktopSettings("{\"launchAtStartup\":true}").launchAtStartup).toBe(true);
    expect(readDesktopSettings("nope").launchAtStartup).toBe(false);
    const secrets = ensureSecrets({}, (size: number) => Buffer.alloc(size, 1));
    expect(secrets.authSecret.length).toBeGreaterThanOrEqual(32);
    expect(crashLine(new Error("boom"))).toContain("boom");
  });

  it("opens only http pages in Chrome", () => {
    expect(chromeLaunchPlan("file:///etc/passwd", "linux", () => true).error).toMatch(/http/);
    const plan = chromeLaunchPlan("https://example.com", "linux", (file) => String(file).endsWith("google-chrome"));
    expect(plan.bin).toBe("/usr/bin/google-chrome");
    expect(plan.args).toEqual(["--new-window", "https://example.com/"]);
  });

  it("writes only after approval and never with a pairing code", async () => {
    const dir = home();
    const note = path.join(dir, "note.txt");
    const held = await embeddedAction({ action: "write", target: note, text: "linen", approved: false });
    expect(held.needsApproval).toBe(true);
    expect(held.ok).toBe(false);
    const saved = await embeddedAction({ action: "write", target: note, text: "linen", approved: true });
    expect(saved.ok).toBe(true);
    expect(readFileSync(note, "utf8")).toBe("linen");
    const blocked = await embeddedAction({ action: "write", target: "/etc/kibotai", text: "nope", approved: true });
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toMatch(/Blocked/);
    const command = await embeddedAction({ action: "command", command: "rm -rf /", root: dir, approved: false });
    expect(command.needsApproval).toBe(true);
    const shell = await embeddedAction({ action: "command", command: "echo hi | rm -rf /", root: dir, approved: true });
    expect(shell.ok).toBe(false);
    expect(shell.message).toMatch(/not run/);
  });

  it("creates the sqlite file and answers the local host", async () => {
    const dir = home();
    const schema = readFileSync(path.join(process.cwd(), "desktop/electron/schema.sql"), "utf8");
    const dbPath = path.join(dir, "kibotai.db");
    ensureDatabase(dbPath, schema);
    expect(demoEmail(dbPath)).toBe("maya@kibotai.app");
    let opened = "";
    const host = await startHost({
      token: "desktop-token",
      hooks: { open: async (route: string) => { opened = route; }, notify: () => undefined, startup: async () => undefined, status: async () => ({ launchAtStartup: false }) },
    });
    const denied = await fetch(`${host.url}/status`);
    expect(denied.status).toBe(401);
    const status = await fetch(`${host.url}/status`, { headers: { authorization: "Bearer desktop-token" } });
    const body = await status.json();
    expect(body.pairing).toBe(false);
    expect(body.native).toBe(true);
    const chrome = await fetch(`${host.url}/action`, {
      method: "POST",
      headers: { authorization: "Bearer desktop-token", "content-type": "application/json" },
      body: JSON.stringify({ action: "chrome", url: "https://example.com", approved: false }),
    });
    const held = await chrome.json();
    expect(held.needsApproval).toBe(true);
    await fetch(`${host.url}/action`, {
      method: "POST",
      headers: { authorization: "Bearer desktop-token", "content-type": "application/json" },
      body: JSON.stringify({ action: "open", path: "/home" }),
    });
    expect(opened).toBe("/home");
    await host.close();
    expect(existsSync(dbPath)).toBe(true);
    writeFileSync(path.join(dir, "touched"), "ok");
  });
});
