import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { stopAgent } from "@/lib/agents/stops";
import { apiUser, unauthorized } from "@/lib/server/http";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const job = await prisma.job.findFirst({ where: { userId: user.id, agentId: id }, orderBy: { createdAt: "desc" } });
  if (!job) return NextResponse.json({ job: null });
  return NextResponse.json({ job: { id: job.id, state: job.state, progress: job.progress, result: job.result, title: job.title } });
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
  if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
  stopAgent(id);
  await prisma.job.updateMany({ where: { userId: user.id, agentId: id, state: "running" }, data: { state: "stopped", progress: "Stopped" } });
  return NextResponse.json({ ok: true });
}
