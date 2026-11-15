export const SOFT_CAP = 3;

export type WorkerJobState = "queued" | "running" | "paused" | "stopped" | "done" | "failed";

export function canStartWorker(running: number, cap = SOFT_CAP) {
  return running < cap;
}

const MOVES: Record<WorkerJobState, Partial<Record<"start" | "pause" | "resume" | "stop" | "finish" | "fail", WorkerJobState>>> = {
  queued: { start: "running", stop: "stopped" },
  running: { pause: "paused", stop: "stopped", finish: "done", fail: "failed" },
  paused: { resume: "running", stop: "stopped" },
  stopped: {},
  done: {},
  failed: { start: "queued" },
};

export function moveJob(state: WorkerJobState, action: "start" | "pause" | "resume" | "stop" | "finish" | "fail") {
  return MOVES[state][action] ?? null;
}

export type QueueJob = {
  id: string;
  state: WorkerJobState;
  attempts: number;
  maxAttempts: number;
  workerId: string | null;
};

/** Claim the oldest queued job when the worker is under the soft cap. Failed jobs retry until maxAttempts. */
export function claimJob(jobs: QueueJob[], workerId: string, running: number, cap = SOFT_CAP) {
  if (!canStartWorker(running, cap)) return null;
  const next = jobs.find((job) => job.state === "queued" && job.attempts < job.maxAttempts);
  if (!next) return null;
  return { ...next, state: "running" as const, workerId, attempts: next.attempts + 1 };
}

export function retryJob(job: QueueJob): QueueJob {
  if (job.attempts >= job.maxAttempts) return { ...job, state: "failed", workerId: null };
  return { ...job, state: "queued", workerId: null };
}
