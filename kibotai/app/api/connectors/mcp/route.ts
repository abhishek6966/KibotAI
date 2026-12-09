import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { listMcpTools } from "@/lib/assistant/mcp";
import { jsonParse } from "@/lib/utils";

const schema = z.object({ agentId: z.string().max(80).optional() });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const agentId = body.agentId ?? "";
    const grant = await prisma.connectorGrant.findUnique({ where: { userId_agentId_connectorId: { userId: user.id, agentId, connectorId: "mcp" } } });
    if (!grant || grant.decision !== "allow") return fail(new Error("Grant MCP for this agent before listing tools."));
    const config = jsonParse<{ url?: string; command?: string; args?: string[] }>(grant.configJson, {});
    const listed = await listMcpTools(config);
    if ("error" in listed) return fail(new Error(listed.error));
    return NextResponse.json({ tools: listed.tools });
  } catch (error) {
    return fail(error);
  }
}
