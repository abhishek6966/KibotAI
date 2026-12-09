import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { controlRun, freshRun, type RunSnapshot } from "@/lib/agents/checkpoint";
import { resolveBudgets } from "@/lib/agents/budgets";

const schema = z.object({
  action: z.enum(["start", "pause", "resume", "cancel"]).optional(),
  goal: z.string().max(4000).optional(),
});

function readRun(row: { id: string; goal: string; status: string; step: number; stateJson: string; updatedAt: Date }): RunSnapshot {
  const parsed = JSON.parse(row.stateJson || "{}") as Partial<RunSnapshot>;
  return {
    id: row.id,
    goal: row.goal,
    status: (row.status as RunSnapshot["status"]) || "running",
    step: row.step,
    completed: parsed.completed ?? [],
    scratchpad: parsed.scratchpad ?? "",
    question: parsed.question ?? "",
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const rows = await prisma.agentRun.findMany({ where: { userId: user.id, agentId: id }, orderBy: { updatedAt: "desc" }, take: 8 });
  return NextResponse.json({ runs: rows.map(readRun) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
    if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    const body = schema.parse(await request.json().catch(() => ({})));
    const latest = await prisma.agentRun.findFirst({ where: { userId: user.id, agentId: id }, orderBy: { updatedAt: "desc" } });
    if (!latest || body.action === "start") {
      const snap = freshRun("pending", body.goal || "Continue the current task");
      const created = await prisma.agentRun.create({
        data: {
          userId: user.id,
          agentId: id,
          goal: snap.goal,
          status: "running",
          budgetJson: JSON.stringify(resolveBudgets()),
          stateJson: JSON.stringify(snap),
        },
      });
      return NextResponse.json({ run: readRun(created) });
    }
    const action = body.action === "pause" || body.action === "resume" || body.action === "cancel" ? body.action : "pause";
    const next = controlRun(readRun(latest), action);
    const updated = await prisma.agentRun.update({
      where: { id: latest.id },
      data: { status: next.status, stateJson: JSON.stringify(next), step: next.step },
    });
    return NextResponse.json({ run: readRun(updated) });
  } catch (error) {
    return fail(error);
  }
}
