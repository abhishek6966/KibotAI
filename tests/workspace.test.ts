import { describe, expect, it, vi } from "vitest";
import { workspaceActionSchema } from "@/lib/agents/workspace";
import { permissionMap } from "@/lib/agents/permissions";

vi.mock("server-only", () => ({}));

describe("agent workspace actions", () => {
  it("accepts project-relative paths and rejects traversal, absolute, and secret paths", () => {
    const parse = (name: string) => workspaceActionSchema.safeParse({
      action: "create_project_file",
      projectId: "project-1",
      name,
      content: "safe",
    });

    expect(parse("src/components/App.tsx").success).toBe(true);
    expect(parse("src\\components\\App.tsx").success).toBe(true);
    expect(parse("../outside.txt").success).toBe(false);
    expect(parse("C:\\outside.txt").success).toBe(false);
    expect(parse(".env.local").success).toBe(false);
  });

  it("limits website edits to safe relative files and bounded content", () => {
    const parse = (files: Record<string, string>) => workspaceActionSchema.safeParse({
      action: "update_website",
      id: "site-1",
      files,
    });

    expect(parse({ "src/index.html": "<main>Ready</main>" }).success).toBe(true);
    expect(parse({ "../index.html": "<main>Unsafe</main>" }).success).toBe(false);
    expect(parse({ ".env": "API_KEY=secret" }).success).toBe(false);
    expect(parse(Object.fromEntries(Array.from({ length: 51 }, (_, index) => [`file-${index}.txt`, "x"]))).success).toBe(false);
  });

  it("asks by default for changes and deletion while allowing explicit pre-approval", () => {
    const defaults = permissionMap(null, ["manage", "delete"]);
    expect(defaults.manage).toBe("ask");
    expect(defaults.delete).toBe("ask");
    expect(permissionMap(JSON.stringify({ manage: "allow" }), ["manage", "delete"]).manage).toBe("allow");
    expect(permissionMap(JSON.stringify({ manage: "allow" }), ["manage", "delete"]).delete).toBe("ask");
  });
});
