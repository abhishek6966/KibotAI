import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { permissionMap, revokePermission } from "@/lib/agents/permissions";
import { classifyCommand, detectPort, insideRoot, isSystemPath, loopDecision, parseDiagnostics, proposeDiff, safeEnv, scaffoldPlan } from "@/lib/terminal/policy";

describe("terminal policy", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibotai-proj-"));

  it("allows npm test inside the project and asks for destructive commands", () => {
    expect(classifyCommand("npm test", root)).toBe("allow");
    expect(classifyCommand("git status", root)).toBe("allow");
    expect(classifyCommand("rm -rf .", root)).toBe("ask");
    expect(classifyCommand("reg add HKCU\\Software\\Kibotai", root)).toBe("ask");
    expect(classifyCommand("npm test", "/etc")).toBe("block");
    expect(isSystemPath("C:\\Windows\\System32\\cmd.exe")).toBe(true);
  });

  it("strips secrets, parses errors, and stops the loop", () => {
    expect(safeEnv({ PATH: "/usr/bin", OPENAI_API_KEY: "sk-secret", PASSWORD: "nope" }).OPENAI_API_KEY).toBeUndefined();
    const diagnostics = parseDiagnostics("src/app.ts:12:3: error TS2304: Cannot find name 'lint'.");
    expect(diagnostics[0]).toMatchObject({ file: "src/app.ts", line: 12, column: 3 });
    expect(proposeDiff(diagnostics[0])).toContain("src/app.ts");
    expect(loopDecision(0, 1)).toBe("green");
    expect(loopDecision(1, 3)).toBe("ask");
    expect(detectPort("ready on http://127.0.0.1:47231")).toBe(47231);
  });

  it("keeps a new project inside the parent the user confirmed", () => {
    const plan = scaffoldPlan(root, "Harbor Goods");
    expect(insideRoot(root, plan.root)).toBe(true);
    expect(plan.dirs.some((dir) => dir.endsWith(`${path.sep}.kibotai`))).toBe(true);
    expect(plan.manifest.name).toBe("Harbor-Goods");
    rmSync(root, { recursive: true, force: true });
  });

  it("revokes terminal and project folders", () => {
    const raw = revokePermission("{}", "terminal");
    const map = permissionMap(revokePermission(raw, "projectFolders"), []);
    expect(map.terminal).toBe("deny");
    expect(map.projectFolders).toBe("deny");
  });
});
