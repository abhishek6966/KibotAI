import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const MAX_AGENT_RUN_DURATION_MS = 10 * 60_000;
export const MAX_AGENT_RUN_TOKENS = 100_000;
const LOCK_STALE_AFTER_MS = MAX_AGENT_RUN_DURATION_MS + 60_000;

export class AgentBusyError extends Error {}

export async function acquireAgentRunLocks(input: { userId: string; agentIds: string[]; runId: string; now?: Date }) {
  const agentIds = [...new Set(input.agentIds)];
  if (!agentIds.length) return;
  const now = input.now ?? new Date();
  await prisma.agentRunLock.deleteMany({
    where: { userId: input.userId, createdAt: { lt: new Date(now.getTime() - LOCK_STALE_AFTER_MS) } },
  });
  try {
    await prisma.agentRunLock.createMany({
      data: agentIds.map((agentId) => ({ userId: input.userId, agentId, runId: input.runId })),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AgentBusyError("One or more selected agents are already working on another task. Wait for them to finish; their work was not interrupted.");
    }
    throw error;
  }
}

export async function releaseAgentRunLocks(userId: string, runId: string) {
  await prisma.agentRunLock.deleteMany({ where: { userId, runId } });
}
