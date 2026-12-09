export type ApprovalDecision = "allow" | "ask" | "deny";

export type ApprovalRecord = { action: string; decision: "allow" | "deny" };

const DESTRUCTIVE = /\b(delete|remove|drop|overwrite|purchase|buy|pay|charge|send|email|submit|post|publish|install)\b/i;

export function actionKey(action: string) {
  return action.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Reversible work inside the agent's scope can proceed. Sending, paying, deleting, and submitting always ask. A recorded denial is final. */
export function decideAction(action: string, options: { inScope: boolean; records: ApprovalRecord[] }): ApprovalDecision {
  const key = actionKey(action);
  if (options.records.some((record) => actionKey(record.action) === key && record.decision === "deny")) return "deny";
  if (DESTRUCTIVE.test(action)) return "ask";
  if (options.inScope) return "allow";
  return "ask";
}

export function auditLine(agentName: string, action: string, decision: ApprovalDecision) {
  return `${agentName}: ${decision} ${actionKey(action)}`;
}
