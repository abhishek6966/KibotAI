import path from "node:path";

export type CommandDecision = "allow" | "ask" | "block";

const SYSTEM = [
  "/etc", "/usr", "/bin", "/sbin", "/boot", "/proc", "/sys", "/dev", "/lib", "/lib64", "/opt", "/root",
  "/System", "/private/etc", "/private/var",
];

const READONLY = /^(?:ls|dir|pwd|type|cat|git\s+status|git\s+diff|git\s+log|npm\s+test|npm\s+run\s+test|node\s+--version)(?:\s+[\w./-]+)?$/i;

const DESTRUCTIVE = /\b(rm\s+-rf|rm\s+-fr|del\s+\/s|format\s+|mkfs|diskpart|reg\s+(?:add|delete)|Remove-Item\b.*-Recurse|shutdown\b|reboot\b|:(){:|:&};:)\b/i;

export function isSystemPath(target: string) {
  const raw = target.replace(/\\/g, "/");
  const resolved = path.resolve(target).replace(/\\/g, "/");
  const blocked = (value: string) => {
    if (/^[A-Za-z]:\/(?:Windows|Program Files(?: \(x86\))?|WinNT)(?:\/|$)/i.test(value)) return true;
    return SYSTEM.some((prefix) => value === prefix || value.startsWith(`${prefix}/`));
  };
  return blocked(raw) || blocked(resolved);
}

export function insideRoot(root: string, target: string) {
  const base = path.resolve(root);
  const next = path.resolve(target);
  return next === base || next.startsWith(base + path.sep);
}

/** Allow-list commands inside the project may run. Destructive commands and anything outside the root always ask. System paths never run. */
export function classifyCommand(line: string, root: string): CommandDecision {
  const text = line.trim();
  if (!text) return "block";
  if (isSystemPath(text) || isSystemPath(root)) return "block";
  const mentioned = text.split(/\s+/).filter((part) => part.startsWith("/") || /^[A-Za-z]:\\/.test(part));
  if (mentioned.some((part) => isSystemPath(part) || !insideRoot(root, part))) {
    if (mentioned.some((part) => isSystemPath(part))) return "block";
    return "ask";
  }
  if (DESTRUCTIVE.test(text)) return "ask";
  if (READONLY.test(text)) return "allow";
  return "ask";
}

const SECRET = /SECRET|TOKEN|PASSWORD|KEY|CREDENTIAL|COOKIE/i;

export function safeEnv(env: Record<string, string | undefined>) {
  const next: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || SECRET.test(name)) continue;
    next[name] = value;
  }
  return next;
}

export type Diagnostic = { file: string; line: number; column: number; message: string };

export function parseDiagnostics(output: string): Diagnostic[] {
  const found: Diagnostic[] = [];
  for (const row of output.split(/\r?\n/)) {
    const match = row.match(/^(.+?):(\d+):(\d+):\s*(?:error|warning)?\s*(.+)$/i) || row.match(/^(.+?)\((\d+),(\d+)\):\s*(?:error|warning)?\s*(.+)$/i);
    if (!match) continue;
    found.push({ file: match[1], line: Number(match[2]), column: Number(match[3]), message: match[4].trim() });
  }
  return found;
}

export function proposeDiff(item: Diagnostic) {
  const file = item.file.replace(/\\/g, "/");
  return `--- a/${file}\n+++ b/${file}\n@@ -${item.line},1 +${item.line},1 @@\n-// ${item.message}\n+// fix: ${item.message}\n`;
}

export function loopDecision(exitCode: number, iteration: number, max = 3) {
  if (exitCode === 0) return "green" as const;
  if (iteration >= max) return "ask" as const;
  return "again" as const;
}

export function detectPort(output: string) {
  const match = output.match(/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})/);
  return match ? Number(match[1]) : null;
}

export function scaffoldPlan(parent: string, name: string) {
  const safe = name.trim().replace(/[^\w .-]+/g, "").replace(/\s+/g, "-").slice(0, 60) || "project";
  const root = path.join(path.resolve(parent), safe);
  return {
    name: safe,
    root,
    dirs: ["src", "assets", "docs", "exports", "logs", ".kibotai"].map((dir) => path.join(root, dir)),
    manifest: { name: safe, root, createdAt: new Date().toISOString() },
  };
}

export const LIMITS = { timeoutMs: 20_000, maxBuffer: 200_000 };
