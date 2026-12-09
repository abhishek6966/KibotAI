import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { dedupeMemories, extractMemories, recallScoped } from "@/lib/agents/memory-rank";

const schema = z.object({
  content: z.string().trim().min(1).max(1000).optional(),
  scope: z.enum(["agent", "team"]).optional(),
  forget: z.string().optional(),
  source: z.string().max(8000).optional(),
});

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
  if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
  const own = await prisma.memory.findMany({ where: { agentId: id }, orderBy: { createdAt: "desc" }, take: 40 });
  const team = await prisma.memory.findMany({ where: { scope: "team", agent: { userId: user.id } }, orderBy: { createdAt: "desc" }, take: 40 });
  const q = new URL(request.url).searchParams.get("q") || "";
  const ranked = q
    ? recallScoped([...own, ...team].map((row) => ({ id: row.id, text: row.content, scope: row.scope === "team" ? "team" as const : "agent" as const, agentId: row.agentId })), q, id)
    : [];
  return NextResponse.json({
    memories: own,
    team,
    ranked: ranked.slice(0, 8),
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
    if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    const body = schema.parse(await request.json());
    if (body.forget) {
      await prisma.memory.deleteMany({ where: { id: body.forget, agentId: id } });
      return NextResponse.json({ ok: true });
    }
    const drafts = body.source ? extractMemories(body.source, body.scope ?? "agent") : [];
    const manual = body.content ? [{ content: body.content, kind: "note" as const, scope: body.scope ?? "agent" }] : [];
    const items = dedupeMemories([...drafts, ...manual].map((item) => ({ ...item, kind: item.kind === "note" ? "fact" : item.kind })));
    const created = [];
    for (const item of items) {
      created.push(await prisma.memory.create({ data: { agentId: id, content: item.content, scope: item.scope, kind: item.kind } }));
    }
    return NextResponse.json({ created });
  } catch (error) {
    return fail(error);
  }
}
