import { runAgentTurn, type RuntimeAgent, type RuntimeMessage, type ToolHandlers } from "@/lib/agents/runtime";

export type LoopEvent =
  | { type: "ack"; text: string }
  | { type: "plan"; text: string }
  | { type: "milestone"; text: string }
  | { type: "verify"; ok: boolean; note: string }
  | { type: "result"; text: string; verified: boolean };

const DONE = /\b(done|finished|completed|sent|published|purchased|submitted|deleted)\b/i;

export function acknowledge(userText: string) {
  const clean = userText.trim().replace(/\s+/g, " ");
  const bit = clean.length > 90 ? `${clean.slice(0, 87)}…` : clean;
  return bit ? `On it. Starting with: ${bit}` : "On it.";
}

/** A completion word needs evidence from a tool or a specialist. Otherwise the run is not done. */
export function verifyClaim(claim: string, evidence: string[]) {
  if (!DONE.test(claim)) return { ok: true, note: "No completion claim." };
  const useful = evidence.map((item) => item.trim()).filter(Boolean);
  if (!useful.length) return { ok: false, note: "Completion was claimed before anything was checked." };
  return { ok: true, note: "A tool result or specialist reply is on record." };
}

export async function runAssistantLoop(options: {
  agent: RuntimeAgent;
  siblings: RuntimeAgent[];
  history: RuntimeMessage[];
  userText: string;
  complete: (messages: RuntimeMessage[]) => Promise<string>;
  tools?: ToolHandlers;
  guidance?: string;
}): Promise<{ events: LoopEvent[]; text: string; verified: boolean; plan: string; delegations: { to: string; task: string; result: string }[]; notes: string[] }> {
  const events: LoopEvent[] = [{ type: "ack", text: acknowledge(options.userText) }];
  const result = await runAgentTurn(options);
  events.push({ type: "plan", text: result.plan || "Answer from what is already known." });
  for (const note of result.notes) events.push({ type: "milestone", text: note });
  for (const delegation of result.delegations) events.push({ type: "milestone", text: `${delegation.to}: ${delegation.task}` });
  const evidence = [...result.notes, ...result.delegations.map((item) => item.result)];
  const check = verifyClaim(result.text, evidence);
  events.push({ type: "verify", ok: check.ok, note: check.note });
  const text = check.ok ? result.text : `${result.text}\n\nNot verified: ${check.note}`;
  events.push({ type: "result", text, verified: check.ok });
  return { events, text, verified: check.ok, plan: result.plan, delegations: result.delegations, notes: result.notes };
}
