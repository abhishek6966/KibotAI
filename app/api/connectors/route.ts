import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { CONNECTORS, grantDecision, parseMcpEndpoint, providerReady } from "@/lib/assistant/suite";
import { providerFor } from "@/lib/oauth/flow";
import { encryptSecret } from "@/lib/crypto";

const schema = z.object({
  agentId: z.string().max(80).optional(),
  connectorId: z.string().min(1).max(40),
  decision: z.enum(["allow", "deny"]),
  url: z.string().max(500).optional(),
  command: z.string().max(80).optional(),
  args: z.array(z.string().max(80)).max(8).optional(),
  header: z.string().max(400).optional(),
});

export async function GET(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const agentId = new URL(request.url).searchParams.get("agentId") ?? "";
  const [grants, apps, tokens] = await Promise.all([
    prisma.connectorGrant.findMany({ where: { userId: user.id, agentId } }),
    prisma.oAuthApp.findMany({ where: { userId: user.id } }),
    prisma.oAuthToken.findMany({ where: { userId: user.id } }),
  ]);
  return NextResponse.json({
    redirectUri: `${new URL(request.url).origin}/api/oauth/callback`,
    connectors: CONNECTORS.map((item) => {
      const oauth = providerFor(item.id);
      const app = oauth ? apps.find((row) => row.provider === oauth.id) : null;
      const token = tokens.find((row) => row.connectorId === item.id);
      const ready = Boolean(app) || providerReady(item, process.env);
      const status = token?.status === "error" ? "error" : token ? "connected" : ready ? "connect" : "setup";
      return {
        id: item.id,
        name: item.name,
        auth: item.auth,
        status,
        account: token?.accountLabel || "",
        scopes: oauth?.scopes ?? [],
        consoleUrl: oauth?.consoleUrl ?? "",
        decision: grantDecision(grants.map((row) => ({ agentId: row.agentId, connectorId: row.connectorId, decision: row.decision as "allow" | "deny" })), agentId, item.id),
      };
    }),
  });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const known = CONNECTORS.find((item) => item.id === body.connectorId);
    if (!known) return fail(new Error("Unknown connector."));
    let config = "{}";
    if (body.connectorId === "mcp") {
      const endpoint = body.url?.startsWith("http") ? parseMcpEndpoint({ url: body.url }) : parseMcpEndpoint({ command: body.url });
      if ("error" in endpoint) return fail(new Error(endpoint.error));
      config = JSON.stringify({ ...endpoint, headerCipher: body.header ? encryptSecret(body.header) : "" });
    } else if (body.decision === "allow" && known.auth === "oauth") {
      const oauth = providerFor(known.id);
      const app = oauth ? await prisma.oAuthApp.findUnique({ where: { userId_provider: { userId: user.id, provider: oauth.id } } }) : null;
      if (!app && !providerReady(known, process.env)) return fail(new Error(`Set up ${known.name} before granting it.`));
    } else if (body.decision === "allow" && !providerReady(known, process.env) && known.id !== "mcp") {
      return fail(new Error(`${known.name} needs ${known.env} on the server.`));
    }
    const agentId = body.agentId ?? "";
    await prisma.connectorGrant.upsert({
      where: { userId_agentId_connectorId: { userId: user.id, agentId, connectorId: body.connectorId } },
      update: { decision: body.decision, configJson: config },
      create: { userId: user.id, agentId, connectorId: body.connectorId, decision: body.decision, configJson: config },
    });
    await prisma.agentAudit.create({
      data: { userId: user.id, agentName: agentId || "all", action: "connector", decision: body.decision, detail: body.connectorId },
    }).catch(() => undefined);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
