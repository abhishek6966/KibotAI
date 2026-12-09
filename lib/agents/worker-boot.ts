import { nextRun } from "@/lib/cron";
import { prisma } from "@/lib/db";

const globalWorker = globalThis as typeof globalThis & { __kibotaiWorker?: ReturnType<typeof setInterval> };

export function startDurableWorker() {
  if (globalWorker.__kibotaiWorker) return;
  globalWorker.__kibotaiWorker = setInterval(() => {
    void tickRoutines().catch(() => undefined);
  }, 60_000);
  void tickRoutines().catch(() => undefined);
}

export async function tickRoutines(now = new Date()) {
  const due = await prisma.routine.findMany({
    where: { enabled: true, nextRunAt: { lte: now } },
    take: 20,
  });
  for (const routine of due) {
    const existing = await prisma.job.findFirst({
      where: { userId: routine.userId, agentId: routine.agentId, title: `Routine ${routine.id}`, state: { in: ["queued", "running"] } },
    });
    if (!existing) {
      await prisma.job.create({
        data: {
          userId: routine.userId,
          agentId: routine.agentId,
          title: `Routine ${routine.id}`,
          payload: routine.prompt,
          state: "queued",
          progress: "Queued by the background worker",
        },
      });
      await prisma.inboxNote.create({
        data: {
          userId: routine.userId,
          title: "Routine queued",
          body: routine.prompt.slice(0, 240),
          href: "/agents/activity",
        },
      });
    }
    await prisma.routine.update({
      where: { id: routine.id },
      data: { lastRunAt: now, nextRunAt: nextRun(routine.cron, now) },
    });
  }
  return due.length;
}
