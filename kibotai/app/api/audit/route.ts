import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, unauthorized } from "@/lib/server/http";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const rows = await prisma.agentAudit.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 });
  return NextResponse.json({
    entries: rows.map((row) => ({ id: row.id, agentName: row.agentName, action: row.action, decision: row.decision, detail: row.detail, at: row.createdAt.toISOString() })),
  });
}
