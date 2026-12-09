import { runAgentTurn, type RuntimeAgent, type RuntimeMessage, type ToolHandlers, type Delegation } from "@/lib/agents/runtime";
import { acknowledge, verifyClaim, type LoopEvent } from "@/lib/agents/loop";

import { DEFAULT_BUDGETS } from "@/lib/agents/budgets";

export const STEP_CAP = DEFAULT_BUDGETS.steps;

export type Artifact = { name: string; href: string; mime: string };

const ARTIFACT = /ARTIFACT:\s*(\{[\s\S]*?\})/g;

export function readArtifacts(text: string): Artifact[] {
  const found: Artifact[] = [];
  for (const match of text.matchAll(ARTIFACT)) {
    try {
      const parsed = JSON.parse(match[1]) as Artifact;
      if (parsed.href && parsed.name) found.push({ name: parsed.name, href: parsed.href, mime: parsed.mime || "text/plain" });
    } catch {
      /* ignore a bad artifact line */
    }
  }
  return found;
}

export function stripArtifacts(text: string) {
  return text.replace(ARTIFACT, "").trim();
}

/**
 * Plan, act, check, continue.
 * Stops on needs-input, a step cap, or a reply that does not ask for another tool.
 * A completion word without tool evidence is not reported as done.
 */
export async function runAgentCycle(options: {
  agent: RuntimeAgent;
  siblings: RuntimeAgent[];
  history: RuntimeMessage[];
  userText: string;
  complete: (messages: RuntimeMessage[]) => Promise<string>;
  tools?: ToolHandlers;
  guidance?: string;
  cap?: number;
  cancelled?: () => boolean;
  onEvent?: (event: LoopEvent) => void;
}): Promise<{ events: LoopEvent[]; text: string; verified: boolean; plan: string; delegations: Delegation[]; notes: string[]; artifacts: Artifact[]; needsInput: boolean }> {
  const cap = options.cap ?? STEP_CAP;
  const events: LoopEvent[] = [];
  const push = (event: LoopEvent) => {
    events.push(event);
    options.onEvent?.(event);
  };
  push({ type: "ack", text: acknowledge(options.userText) });
  const notes: string[] = [];
  const delegations: Delegation[] = [];
  const artifacts: Artifact[] = [];
  let plan = "";
  let text = "";
  let needsInput = false;
  let history = options.history;
  let userText = options.userText;
  let steps = 0;

  while (steps < cap) {
    if (options.cancelled?.()) {
      push({ type: "verify", ok: false, note: "Stopped." });
      return { events, text: text || "Stopped.", verified: false, plan, delegations, notes, artifacts, needsInput };
    }
    steps += 1;
    const turn = await runAgentTurn({
      agent: options.agent,
      siblings: steps === 1 ? options.siblings : [],
      history,
      userText,
      complete: options.complete,
      tools: options.tools,
      guidance: options.guidance,
      depth: 0,
    });
    if (!plan && turn.plan) plan = turn.plan;
    push({ type: "plan", text: turn.plan || "Continue from the last result." });
    for (const note of turn.notes) {
      if (!notes.includes(note)) {
        notes.push(note);
        push({ type: "milestone", text: note });
      }
    }
    for (const delegation of turn.delegations) {
      delegations.push(delegation);
      push({ type: "milestone", text: `${delegation.to}: ${delegation.task}` });
    }
    artifacts.push(...readArtifacts(turn.text));
    text = stripArtifacts(turn.text);
    if (turn.notes.includes("needs-input")) {
      needsInput = true;
      break;
    }
    const askedForTool = turn.notes.some((note) => note.includes(":") && !note.startsWith("needs") && !note.startsWith("blocked"));
    const delegated = turn.delegations.length > 0;
    if (!askedForTool && !delegated) break;
    history = [...history, { role: "assistant", content: text }, { role: "user", content: "Check the tool result. If the task is finished, answer. If not, one next TOOL line. Do not say done unless the tool text is enough." }];
    userText = "Continue.";
  }

  if (steps >= cap && !needsInput) notes.push("step-cap");
  const evidence = [...notes.filter((note) => note !== "step-cap" && note !== "needs-input"), ...delegations.map((item) => item.result), ...artifacts.map((item) => item.href)];
  let check = verifyClaim(text, evidence);
  if (!check.ok && steps < cap) {
    const repair = await options.complete([
      { role: "system", content: "You claimed completion without a tool result. Either remove the completion claim or say what is still open. Do not invent a result." },
      { role: "user", content: text },
    ]);
    text = stripArtifacts(repair);
    check = verifyClaim(text, evidence);
  }
  if (!check.ok) text = `${text}\n\nNot verified: ${check.note}`;
  push({ type: "verify", ok: check.ok, note: check.note });
  push({ type: "result", text, verified: check.ok });
  return { events, text, verified: check.ok, plan, delegations, notes, artifacts, needsInput };
}
