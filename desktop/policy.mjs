/**
 * Hard-coded terminal policy for the Desktop Helper.
 * Keep in step with lib/terminal/policy.ts. The UI cannot relax these rules.
 */
import path from "node:path";

const SYSTEM = ["/etc", "/usr", "/bin", "/sbin", "/boot", "/proc", "/sys", "/dev", "/lib", "/opt", "/root", "/System", "/private/etc"];
const READONLY = /^(?:ls|dir|pwd|type|cat|git\s+status|git\s+diff|git\s+log|npm\s+test|npm\s+run\s+test|node\s+--version)(?:\s+[\w./-]+)?$/i;
const DESTRUCTIVE = /\b(rm\s+-rf|rm\s+-fr|del\s+\/s|format\s+|mkfs|diskpart|reg\s+(?:add|delete)|Remove-Item\b.*-Recurse|shutdown\b)\b/i;

export function isSystemPath(target) {
  const raw = String(target).replace(/\\/g, "/");
  let resolved = raw;
  try { resolved = path.resolve(String(target)).replace(/\\/g, "/"); } catch { /* keep raw */ }
  const blocked = (value) => /^[A-Za-z]:\/(?:Windows|Program Files(?: \(x86\))?)(?:\/|$)/i.test(value) || SYSTEM.some((prefix) => value === prefix || value.startsWith(`${prefix}/`));
  return blocked(raw) || blocked(resolved);
}

export function insideRoot(root, target) {
  const base = path.resolve(root);
  const next = path.resolve(target);
  return next === base || next.startsWith(base + path.sep);
}

export function classifyCommand(line, root) {
  const text = String(line || "").trim();
  if (!text || isSystemPath(text) || isSystemPath(root)) return "block";
  const mentioned = text.split(/\s+/).filter((part) => part.startsWith("/") || /^[A-Za-z]:\\/.test(part));
  if (mentioned.some((part) => isSystemPath(part))) return "block";
  if (mentioned.some((part) => !insideRoot(root, part))) return "ask";
  if (DESTRUCTIVE.test(text)) return "ask";
  if (READONLY.test(text)) return "allow";
  return "ask";
}

export function safeEnv(env) {
  const next = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || /SECRET|TOKEN|PASSWORD|KEY|CREDENTIAL|COOKIE/i.test(name)) continue;
    next[name] = value;
  }
  return next;
}
