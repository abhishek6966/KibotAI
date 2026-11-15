import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { AGENT_TEMPLATES, templateByKey } from "@/lib/agents/templates";
import { defaultMascot, type MascotConfig } from "@/lib/mascot";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";
import { permissionMap } from "@/lib/agents/permissions";
import type { AgentTool } from "@/lib/agents/runtime";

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
        instructions: body.instructions || template?.instructions || "Help with the task in front of you. Be specific.",
        modelRef: body.modelRef || "auto",
        tools: JSON.stringify(body.tools || template?.tools || ["delegate"]),
        mascot: JSON.stringify(body.mascot || template?.mascot || defaultMascot(Date.now() % 7)),
        templateKey: template?.key,
      },
    });
    return NextResponse.json({ id: agent.id });
  } catch (error) {
    return fail(error);
  }
}
