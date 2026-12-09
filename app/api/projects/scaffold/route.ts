import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { isSystemPath, scaffoldPlan } from "@/lib/terminal/policy";
import { permissionMap } from "@/lib/agents/permissions";
import { blocksLocalShell } from "@/lib/runtime/hosted";

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  parent: z.string().trim().min(1).max(400),
  confirmed: z.literal(true),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  if (blocksLocalShell()) return fail(new Error("Local folders are off on a hosted deploy."), 403);
  try {
    const body = schema.parse(await request.json());
    const agent = await prisma.agent.findFirst({ where: { userId: user.id } });
    const permissions = permissionMap(null, []);
    if (permissions.projectFolders === "deny" || request.headers.get("x-kibotai-project-folders") === "deny") return fail(new Error("Project folders are revoked."), 403);
    if (isSystemPath(body.parent)) return fail(new Error("That parent folder is a system path."));
    const plan = scaffoldPlan(body.parent || path.join(os.homedir(), "KibotAI Projects"), body.name);
    if (isSystemPath(plan.root)) return fail(new Error("The project path is blocked."));
    for (const dir of plan.dirs) mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(plan.root, ".kibotai", "project.json"), JSON.stringify(plan.manifest, null, 2));
    const project = await prisma.project.create({
      data: {
        userId: user.id,
        name: plan.name,
        description: plan.root,
        rootPath: plan.root,
        agentIds: JSON.stringify(agent ? [agent.id] : []),
      },
    });
    await prisma.agentAudit.create({
      data: { userId: user.id, agentName: agent?.name || "project", action: "projectFolders", decision: "allow", detail: plan.root },
    }).catch(() => undefined);
    return NextResponse.json({ id: project.id, root: plan.root, dirs: plan.dirs.map((dir) => path.relative(plan.root, dir)) });
  } catch (error) {
    return fail(error);
  }
}
