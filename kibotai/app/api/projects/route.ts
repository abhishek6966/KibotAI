import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const projects = await prisma.project.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" }, include: { files: true } });
  return NextResponse.json({
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      description: project.description,
      agentIds: jsonParse<string[]>(project.agentIds, []),
      rootPath: project.rootPath,
      lastRunAt: project.lastRunAt?.toISOString() ?? null,
      activityAt: project.activityAt.toISOString(),
      files: project.files.map((file) => ({ id: file.id, name: file.name, content: file.content })),
    })),
  });
}

const schema = z.object({ name: z.string().trim().min(1).max(80), description: z.string().max(400).optional(), agentIds: z.array(z.string()).optional() });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const project = await prisma.project.create({ data: { userId: user.id, name: body.name, description: body.description ?? "", agentIds: JSON.stringify(body.agentIds ?? []) } });
    return NextResponse.json({ id: project.id });
  } catch (error) {
    return fail(error);
  }
}
