import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AGENT_TEMPLATES, templateByKey } from "@/lib/agents/templates";
import { defaultMascot, type MascotConfig } from "@/lib/mascot";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";
import { permissionMap } from "@/lib/agents/permissions";
import type { AgentTool } from "@/lib/agents/runtime";
import { assertCron, nextRun } from "@/lib/cron";
import { phraseToCron } from "@/lib/cron-phrase";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const agents = await prisma.agent.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, include: { routines: true, memories: { take: 8, orderBy: { createdAt: "desc" } } } });
  return NextResponse.json({
    templates: AGENT_TEMPLATES,
    agents: agents.map((agent) => {
      const tools = [...new Set<AgentTool>([...jsonParse<AgentTool[]>(agent.tools, []), "history", "workspace", "manage"])];
      return {
        id: agent.id,
        name: agent.name,
        description: agent.description,
        instructions: agent.instructions,
        modelRef: agent.modelRef,
        tools,
        permissions: permissionMap(agent.permissionsJson, tools),
        mascot: jsonParse<MascotConfig>(agent.mascot, defaultMascot()),
        voice: jsonParse<{ voice?: string; rate?: number; pushToTalk?: boolean }>(agent.voiceJson, { voice: "alloy", rate: 1, pushToTalk: false }),
        templateKey: agent.templateKey,
        memories: agent.memories.map((item) => ({ id: item.id, content: item.content })),
        routines: agent.routines.map((item) => ({ id: item.id, cron: item.cron, prompt: item.prompt, enabled: item.enabled, nextRunAt: item.nextRunAt?.toISOString() ?? null })),
      };
    }),
  });
}

const schema = z.object({
  templateKey: z.string().optional(),
  name: z.string().trim().min(1).max(40).optional(),
  description: z.string().max(200).optional(),
  instructions: z.string().max(8000).optional(),
  modelRef: z.string().max(200).optional(),
  tools: z.array(z.enum(["search", "history", "workspace", "manage", "document", "image", "slides", "website", "delegate"])).optional(),
  mascot: z.record(z.string(), z.unknown()).optional(),
  voice: z.object({ voice: z.string().max(40).optional(), rate: z.number().min(0.7).max(1.4).optional(), pushToTalk: z.boolean().optional() }).optional(),
  permissions: z.record(z.string(), z.enum(["allow", "ask", "deny"])).optional(),
  memory: z.string().max(1000).optional(),
  routine: z.object({ cron: z.string(), prompt: z.string().min(1).max(2000) }).optional(),
  skills: z.array(z.string().max(80)).optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const template = body.templateKey ? templateByKey(body.templateKey) : null;
    const agent = await prisma.agent.create({
      data: {
        userId: user.id,
        name: body.name || template?.name || "New agent",
        description: body.description || template?.description || "",
        instructions: body.skills?.length
          ? `${body.instructions || template?.instructions || "Help with the task in front of you. Be specific."}\n\nSkills:\n${body.skills.join(", ")}`
          : (body.instructions || template?.instructions || "Help with the task in front of you. Be specific."),
        modelRef: body.modelRef || "auto",
        tools: JSON.stringify(body.tools || template?.tools || ["delegate"]),
        mascot: JSON.stringify(body.mascot || template?.mascot || defaultMascot(Date.now() % 7)),
        voiceJson: JSON.stringify({ voice: body.voice?.voice || "alloy", rate: body.voice?.rate ?? 1, pushToTalk: body.voice?.pushToTalk ?? false }),
        permissionsJson: body.permissions ? JSON.stringify(body.permissions) : undefined,
        templateKey: template?.key,
      },
    });
    if (body.memory) await prisma.memory.create({ data: { agentId: agent.id, content: body.memory } });
    if (body.routine) {
      const cron = phraseToCron(body.routine.cron) || assertCron(body.routine.cron);
      await prisma.routine.create({ data: { userId: user.id, agentId: agent.id, cron, prompt: body.routine.prompt, nextRunAt: nextRun(cron) } });
    }
    return NextResponse.json({ id: agent.id });
  } catch (error) {
    return fail(error);
  }
}
