export type AgentMail = { from: string; to: string; kind: "handoff" | "note"; body: string };

/** A lead may hand a slice to a named specialist. A specialist note cannot carry a new tool command. */
export function acceptHandoff(message: AgentMail, role: "lead" | "specialist") {
  if (message.kind === "note") return !/^(?:TOOL|DELEGATE):/im.test(message.body);
  if (role !== "lead") return false;
  return message.to.trim().length > 0 && message.body.trim().length > 0 && !/^(?:TOOL|DELEGATE):/im.test(message.body);
}
