import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCron, nextRun } from "@/lib/cron";
import { PERMISSION_KEYS, revokePermission, setPermission } from "@/lib/agents/permissions";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

const schema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  description: z.string().max(200).optional(),
  instructions: z.string().max(8000).optional(),
  modelRef: z.string().max(200).optional(),
  tools: z.array(z.string()).optional(),
  mascot: z.record(z.string(), z.unknown()).optional(),
  memory: z.string().trim().min(1).max(1000).optional(),
  routine: z.object({ cron: z.string(), prompt: z.string().min(1).max(2000), enabled: z.boolean().optional() }).optional(),
  revoke: z.string().max(40).optional(),
  revokeAll: z.boolean().optional(),
  permission: z.object({
    key: z.enum(["workspace", "manage", "delete"]),
    value: z.enum(["allow", "ask", "deny"]),
  }).optional(),
  voice: z.object({ voice: z.string().max(40).optional(), rate: z.number().optional(), pushToTalk: z.boolean().optional() }).optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
    if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    const body = schema.parse(await request.json());
    let permissions = agent.permissionsJson;
    if (body.revokeAll) {
      for (const key of PERMISSION_KEYS) permissions = revokePermission(permissions, key);
    } else if (body.revoke) permissions = revokePermission(permissions, body.revoke);
    if (body.permission) permissions = setPermission(permissions, body.permission.key, body.permission.value);
    const voice = body.voice ? { ...JSON.parse(agent.voiceJson || "{}"), ...body.voice } : null;
    await prisma.agent.update({
      where: { id },
      data: {
        name: body.name ?? agent.name,
        description: body.description ?? agent.description,
        instructions: body.instructions ?? agent.instructions,
        modelRef: body.modelRef ?? agent.modelRef,
        tools: body.tools ? JSON.stringify(body.tools) : agent.tools,
        permissionsJson: permissions,
        mascot: body.mascot ? JSON.stringify(body.mascot) : agent.mascot,
        voiceJson: voice ? JSON.stringify(voice) : agent.voiceJson,
      },
    });
    if (body.revoke || body.revokeAll || body.permission) {
      await prisma.agentAudit.create({
        data: {
          userId: user.id,
          agentName: agent.name,
          action: "permission",
          decision: body.permission?.value ?? "deny",
          detail: body.revokeAll ? "all" : body.permission?.key ?? body.revoke ?? "",
        },
      });
    }
    if (body.memory) await prisma.memory.create({ data: { agentId: id, content: body.memory } });
    if (body.routine) {
      const cron = assertCron(body.routine.cron);
      await prisma.routine.create({
        data: {
          userId: user.id,
          agentId: id,
          cron,
          prompt: body.routine.prompt,
          enabled: body.routine.enabled ?? true,
          nextRunAt: nextRun(cron),
        },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
  if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
  await prisma.agent.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
