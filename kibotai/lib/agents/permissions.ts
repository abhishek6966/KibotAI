import { jsonParse } from "@/lib/utils";

export const PERMISSION_KEYS = ["search", "history", "workspace", "manage", "document", "image", "slides", "website", "delegate", "send", "delete", "pay", "submit", "terminal", "projectFolders"] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type PermissionValue = "allow" | "ask" | "deny";

const ALWAYS_ASK = new Set<PermissionKey>(["manage", "send", "delete", "pay", "submit", "terminal", "projectFolders"]);
const ALWAYS_ALLOW = new Set<PermissionKey>(["workspace", "history"]);

export function isPermissionKey(value: string): value is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(value);
}

/** Stored JSON wins. Mutations and external actions ask by default; workspace and history are read-only. */
export function permissionMap(raw: string | null | undefined, tools: string[]): Record<PermissionKey, PermissionValue> {
  const stored = jsonParse<Partial<Record<PermissionKey, PermissionValue>>>(raw || "{}", {});
  const map = {} as Record<PermissionKey, PermissionValue>;
  for (const key of PERMISSION_KEYS) {
    const value = stored[key];
    if (value === "allow" || value === "ask" || value === "deny") map[key] = value;
    else if (ALWAYS_ALLOW.has(key)) map[key] = "allow";
    else if (ALWAYS_ASK.has(key)) map[key] = "ask";
    else map[key] = tools.includes(key) ? "allow" : "ask";
  }
  return map;
}

export function blockTerminal(decision: string | null | undefined) {
  return decision === "deny";
}

export function runIfTerminalAllowed(decision: string, exec: () => void) {
  if (blockTerminal(decision)) return "denied" as const;
  exec();
  return "ran" as const;
}

export function revokePermission(raw: string | null | undefined, key: string) {
  const stored = jsonParse<Record<string, string>>(raw || "{}", {});
  stored[key] = "deny";
  return JSON.stringify(stored);
}

export function setPermission(raw: string | null | undefined, key: PermissionKey, value: PermissionValue) {
  const stored = jsonParse<Record<string, PermissionValue>>(raw || "{}", {});
  stored[key] = value;
  return JSON.stringify(stored);
}
