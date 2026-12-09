import { claimJob, moveJob, type QueueJob, type WorkerJobState } from "@/lib/agents/workers";

export type RoutineRow = { id: string; cron: string; enabled: boolean; nextRunAt: string | null; prompt: string; agentId: string };

export function dueRoutines(rows: RoutineRow[], now: Date) {
  return rows.filter((row) => row.enabled && row.nextRunAt && new Date(row.nextRunAt).getTime() <= now.getTime());
}

export function enqueueRoutine(jobs: QueueJob[], routine: RoutineRow): QueueJob[] {
  if (jobs.some((job) => job.id === `routine:${routine.id}` && (job.state === "queued" || job.state === "running"))) return jobs;
  return [...jobs, { id: `routine:${routine.id}`, state: "queued", attempts: 0, maxAttempts: 3, workerId: null }];
}

export function workerTick(jobs: QueueJob[], workerId: string, running: number) {
  const claimed = claimJob(jobs, workerId, running);
  if (!claimed) return { jobs, claimed: null as QueueJob | null };
  return { jobs: jobs.map((job) => job.id === claimed.id ? claimed : job), claimed };
}

export function finishJob(jobs: QueueJob[], id: string, action: "finish" | "fail" | "pause"): QueueJob[] {
  return jobs.map((job) => {
    if (job.id !== id) return job;
    const next = moveJob(job.state, action === "finish" ? "finish" : action === "pause" ? "pause" : "fail");
    return next ? { ...job, state: next as WorkerJobState } : job;
  });
}

export function completionNote(title: string, body: string) {
  return { title, body, href: "/agents/activity" };
}
