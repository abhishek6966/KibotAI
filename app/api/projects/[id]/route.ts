import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

const schema = z.object({
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(400).optional(),
  agentIds: z.array(z.string()).optional(),
  file: z.object({ name: z.string().min(1).max(120), content: z.string().max(100_000) }).optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const project = await prisma.project.findFirst({ where: { id, userId: user.id } });
    if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    const body = schema.parse(await request.json());
    await prisma.project.update({
      where: { id },
      data: {
        name: body.name ?? project.name,
        description: body.description ?? project.description,
        agentIds: body.agentIds ? JSON.stringify(body.agentIds) : project.agentIds,
        activityAt: new Date(),
      },
    });
    if (body.file) await prisma.projectFile.create({ data: { projectId: id, name: body.file.name, content: body.file.content } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
