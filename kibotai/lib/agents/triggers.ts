export type RoutineTrigger =
  | { kind: "cron"; cron: string }
  | { kind: "webhook"; path: string }
  | { kind: "email"; from: string }
  | { kind: "file"; path: string }
  | { kind: "site"; url: string }
  | { kind: "github"; event: string };

export type TriggerEvent =
  | { kind: "webhook"; path: string }
  | { kind: "email"; from: string }
  | { kind: "file"; path: string }
  | { kind: "site"; url: string; fingerprint: string }
  | { kind: "github"; event: string };

export function triggerMatches(trigger: RoutineTrigger, event: TriggerEvent) {
  if (trigger.kind !== event.kind) return false;
  if (trigger.kind === "webhook" && event.kind === "webhook") return trigger.path === event.path;
  if (trigger.kind === "email" && event.kind === "email") return event.from.toLowerCase().endsWith(trigger.from.toLowerCase());
  if (trigger.kind === "file" && event.kind === "file") return event.path === trigger.path || event.path.startsWith(`${trigger.path}/`);
  if (trigger.kind === "site" && event.kind === "site") return trigger.url === event.url;
  if (trigger.kind === "github" && event.kind === "github") return trigger.event === event.event || trigger.event === "*";
  return false;
}

export function isCronTrigger(trigger: string | null | undefined) {
  return !trigger || trigger === "cron";
}

/** Quiet routines stay silent when the watched value has not changed. */
export function shouldStayQuiet(quiet: boolean, previous: string, next: string) {
  return quiet && previous.length > 0 && previous === next;
}
