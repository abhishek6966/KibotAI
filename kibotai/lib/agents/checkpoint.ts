export type RunStatus = "running" | "paused" | "cancelled" | "done" | "needs-input";

export type RunSnapshot = {
  id: string;
  goal: string;
  status: RunStatus;
  step: number;
  completed: string[];
  scratchpad: string;
  question: string;
  updatedAt: string;
};

export function freshRun(id: string, goal: string, now = new Date().toISOString()): RunSnapshot {
  return { id, goal, status: "running", step: 0, completed: [], scratchpad: "", question: "", updatedAt: now };
}

export function applyCheckpoint(run: RunSnapshot, patch: { step: number; status?: RunStatus; completed: string[]; scratchpad: string; question?: string }, now = new Date().toISOString()): RunSnapshot {
  if (run.status === "cancelled" || run.status === "done") return run;
  if (run.status === "paused" && patch.status !== "running" && patch.status !== "cancelled") return { ...run, updatedAt: now };
  return {
    ...run,
    status: patch.status ?? run.status,
    step: patch.step,
    completed: patch.completed,
    scratchpad: patch.scratchpad,
    question: patch.question ?? run.question,
    updatedAt: now,
  };
}

export function controlRun(run: RunSnapshot, action: "pause" | "resume" | "cancel", now = new Date().toISOString()): RunSnapshot {
  if (action === "cancel") return { ...run, status: "cancelled", updatedAt: now };
  if (action === "pause" && run.status === "running") return { ...run, status: "paused", updatedAt: now };
  if (action === "resume" && run.status === "paused") return { ...run, status: "running", updatedAt: now };
  return run;
}

/** A restarted process continues from the last completed step instead of the beginning. */
export function resumePoint(run: RunSnapshot) {
  if (run.status === "cancelled" || run.status === "done") return { continue: false, fromStep: run.step, reason: run.status };
  if (run.status === "paused") return { continue: false, fromStep: run.step, reason: "paused" };
  if (run.status === "needs-input") return { continue: false, fromStep: run.step, reason: "needs-input" };
  return { continue: true, fromStep: run.completed.length, reason: "running" };
}
