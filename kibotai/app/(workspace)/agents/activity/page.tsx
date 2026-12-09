import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ActivityClient } from "@/components/agents/activity-client";

export default async function ActivityPage() {
  const user = await requireUser();
  const [runs, approvals, memories, inbox] = await Promise.all([
    prisma.agentRun.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, take: 6 }),
    prisma.agentApproval.findMany({ where: { userId: user.id, status: "pending" }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.memory.findMany({ where: { agent: { userId: user.id } }, orderBy: { createdAt: "desc" }, take: 12 }),
    prisma.inboxNote.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  return (
    <ActivityClient
      runs={runs.map((run) => {
        const state = JSON.parse(run.stateJson || "{}") as { completed?: string[]; scratchpad?: string };
        return { id: run.id, agentId: run.agentId, goal: run.goal, status: run.status, step: run.step, completed: state.completed ?? [], scratchpad: state.scratchpad ?? "" };
      })}
      approvals={approvals.map((row) => ({ id: row.id, description: row.description }))}
      memories={memories.map((row) => ({ id: row.id, content: row.content, scope: row.scope, kind: row.kind }))}
      inbox={inbox.map((row) => ({ id: row.id, title: row.title, body: row.body }))}
    />
  );
}
