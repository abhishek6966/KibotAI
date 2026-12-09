import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { workspaceActionSchema, executeWorkspaceAction } from "@/lib/agents/workspace";
import { permissionMap } from "@/lib/agents/permissions";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { safeError } from "@/lib/redact";

const schema = z.object({ decision: z.enum(["approve", "deny"]) });

export async function POST(request: Request, context: { params: Promise<{ id: string; approvalId: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id: agentId, approvalId } = await context.params;
    const body = schema.parse(await request.json());
    const approval = await prisma.agentApproval.findFirst({ where: { id: approvalId, agentId, userId: user.id } });
    if (!approval) return NextResponse.json({ error: "Approval not found." }, { status: 404 });
    if (approval.status !== "pending") return NextResponse.json({ error: `This approval is already ${approval.status}.` }, { status: 409 });

    const agent = await prisma.agent.findFirst({ where: { id: agentId, userId: user.id } });
    if (!agent) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    const permissions = permissionMap(agent.permissionsJson, ["workspace", "manage", "delete"]);
    const action = workspaceActionSchema.parse(JSON.parse(approval.actionJson));
    const isDelete = action.action.startsWith("delete_");
    if (permissions.manage === "deny" || (isDelete && permissions.delete === "deny")) {
      await prisma.agentApproval.update({ where: { id: approval.id }, data: { status: "denied", result: "Permission was revoked before approval.", resolvedAt: new Date() } });
      return NextResponse.json({ error: "This action was blocked because its permission was revoked." }, { status: 403 });
    }

    const claimed = await prisma.agentApproval.updateMany({
      where: { id: approval.id, status: "pending" },
      data: { status: body.decision === "approve" ? "executing" : "denied", resolvedAt: body.decision === "deny" ? new Date() : null },
    });
    if (!claimed.count) return NextResponse.json({ error: "This approval was already resolved." }, { status: 409 });

    if (body.decision === "deny") {
      await prisma.agentApproval.update({ where: { id: approval.id }, data: { result: "The user denied this action." } });
      await prisma.agentAudit.create({
        data: { userId: user.id, agentName: agent.name, action: "workspace mutation", decision: "deny", detail: approval.description },
      });
      return NextResponse.json({ ok: true, status: "denied" });
    }

    let result: string;
    try {
      result = await executeWorkspaceAction(user.id, agent.id, action);
    } catch (error) {
      const detail = safeError(error);
      await prisma.agentApproval.update({ where: { id: approval.id }, data: { status: "error", result: detail, resolvedAt: new Date() } });
      await prisma.agentAudit.create({
        data: { userId: user.id, agentName: agent.name, action: "workspace mutation", decision: "error", detail: `${approval.description}: ${detail}` },
      });
      return NextResponse.json({ error: detail }, { status: 400 });
    }

    await prisma.agentApproval.update({ where: { id: approval.id }, data: { status: "approved", result, resolvedAt: new Date() } });
    let auditWarning: string | undefined;
    try {
      await prisma.agentAudit.create({
        data: { userId: user.id, agentName: agent.name, action: "workspace mutation", decision: "allow", detail: approval.description },
      });
    } catch (error) {
      auditWarning = safeError(error);
    }
    return NextResponse.json({ ok: true, status: "approved", result, auditWarning });
  } catch (error) {
    return fail(error);
  }
}
