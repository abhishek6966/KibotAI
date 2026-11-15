import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { exchangeToken, providerFor, shouldRefresh } from "@/lib/oauth/flow";

const schema = z.object({ connectorId: z.string().min(1).max(40) });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const provider = providerFor(body.connectorId);
    const row = await prisma.oAuthToken.findUnique({ where: { userId_connectorId: { userId: user.id, connectorId: body.connectorId } } });
    if (!provider || !row) return fail(new Error("Connect this account before testing it."));
    let access = decryptSecret(row.accessCipher);
    if (shouldRefresh(row.expiresAt?.getTime() ?? null) && row.refreshCipher) {
      const app = await prisma.oAuthApp.findUnique({ where: { userId_provider: { userId: user.id, provider: provider.id } } });
      if (!app) return fail(new Error("The client setup is missing."));
      const refreshed = await exchangeToken(provider, {
        clientId: app.clientId,
        clientSecret: decryptSecret(app.secretCipher),
        refreshToken: decryptSecret(row.refreshCipher),
        redirectUri: `${new URL(request.url).origin}/api/oauth/callback`,
      });
      if ("error" in refreshed) {
        await prisma.oAuthToken.update({ where: { id: row.id }, data: { status: "error" } });
        return fail(new Error(refreshed.error));
      }
      access = refreshed.accessToken;
      await prisma.oAuthToken.update({
        where: { id: row.id },
        data: { accessCipher: encryptSecret(access), expiresAt: refreshed.expiresAt ? new Date(refreshed.expiresAt) : null, status: "connected" },
      });
    }
    const response = await fetch(provider.testUrl, { headers: { authorization: `Bearer ${access}`, accept: "application/json", "Notion-Version": "2022-06-28" } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      await prisma.oAuthToken.update({ where: { id: row.id }, data: { status: "error" } });
      return fail(new Error("The test read failed."));
    }
    return NextResponse.json({ ok: true, sample: summarize(body.connectorId, payload) });
  } catch (error) {
    return fail(error);
  }
}

function summarize(connectorId: string, payload: unknown) {
  const body = payload as { messages?: unknown[]; items?: unknown[]; files?: unknown[]; login?: string; name?: string; email?: string };
  if (connectorId === "gmail") return `${body.messages?.length ?? 0} message id returned.`;
  if (connectorId === "gcal") return `${body.items?.length ?? 0} calendar returned.`;
  if (connectorId === "drive" || connectorId === "gsheets") return `${body.files?.length ?? 0} file returned.`;
  if (body.login || body.name || body.email) return `Signed in as ${body.login || body.name || body.email}.`;
  return "The provider answered.";
}
