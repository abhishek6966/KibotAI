import path from "node:path";
import { blocksLocalShell } from "@/lib/runtime/hosted";

export type Risk = "low" | "medium" | "high";

export type ToolSpec = {
  name: string;
  risk: Risk;
  description: string;
};

export const TOOLS: ToolSpec[] = [
  { name: "search", risk: "low", description: "Search the web and return titles and links." },
  { name: "fetch", risk: "low", description: "Fetch a URL and return readable text." },
  { name: "code", risk: "high", description: "Run code in a sandbox with a timeout." },
  { name: "file_read", risk: "medium", description: "Read a file inside the workspace." },
  { name: "file_write", risk: "high", description: "Write a file inside the workspace." },
  { name: "document", risk: "medium", description: "Create a markdown, docx, or pdf document." },
  { name: "image", risk: "medium", description: "Generate an image with the configured provider." },
  { name: "slides", risk: "medium", description: "Draft a presentation through the slide studio." },
  { name: "http", risk: "high", description: "Call a user-configured connector." },
];

export function toolRisk(name: string): Risk {
  return TOOLS.find((tool) => tool.name === name)?.risk ?? "high";
}

export function needsApproval(name: string, standing: Record<string, "allow" | "ask" | "deny"> = {}) {
  const decision = standing[name];
  if (decision === "deny" || decision === "allow" || decision === "ask") return decision;
  return toolRisk(name) === "high" ? "ask" : "allow";
}

export function readableText(html: string) {
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim() ?? "";
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { title, text: text.slice(0, 4000) };
}

export function workspacePath(root: string, target: string) {
  const base = path.resolve(root);
  const full = path.resolve(base, target);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error("That path is outside the workspace.");
  return full;
}

export async function runCode(code: string, options: { hosted?: boolean; timeoutMs?: number } = {}) {
  const hosted = options.hosted ?? blocksLocalShell();
  const timeoutMs = options.timeoutMs ?? 3000;
  if (hosted || process.env.HOSTED === "true" || process.env.HOSTED === "1") {
    const vm = await import("node:vm");
    const sandbox: { result?: unknown } = { result: undefined };
    vm.runInNewContext(`result = (function () {\n${code}\n})();`, sandbox, { timeout: timeoutMs });
    return { ok: true, text: String(sandbox.result ?? ""), mode: "vm" as const };
  }
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { spawn } = await import("node:child_process");
  const dir = await mkdtemp(path.join(tmpdir(), "kibotai-code-"));
  const file = path.join(dir, "main.js");
  await writeFile(file, code);
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const child = spawn(process.execPath, ["--max-old-space-size=128", file], { cwd: dir, timeout: timeoutMs });
      let out = "";
      let err = "";
      child.stdout.on("data", (chunk) => { out += String(chunk); });
      child.stderr.on("data", (chunk) => { err += String(chunk); });
      child.on("error", reject);
      child.on("close", (codeNum) => {
        if (codeNum === 0) resolve(out.slice(0, 4000));
        else reject(new Error(err.slice(0, 500) || `Code exited ${codeNum}`));
      });
    });
    return { ok: true, text, mode: "process" as const };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
