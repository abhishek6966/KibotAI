import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { exchangeToken, providerFor, readState } from "@/lib/oauth/flow";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const secret = process.env.AUTH_SECRET || "";
  const failed = (message: string) => NextResponse.redirect(new URL(`/settings/connectors?error=${encodeURIComponent(message)}`, url.origin));
  const code = url.searchParams.get("code") || "";
  const parsed = readState(url.searchParams.get("state") || "", secret);
  if (!("state" in parsed)) return failed(parsed.error);
  const provider = providerFor(parsed.state.connectorId);
  if (!provider || !code) return failed("The provider did not return a code.");
  const app = await prisma.oAuthApp.findUnique({ where: { userId_provider: { userId: parsed.state.userId, provider: provider.id } } });
  if (!app) return failed("The client setup is missing.");
  const token = await exchangeToken(provider, {
    clientId: app.clientId,
    clientSecret: decryptSecret(app.secretCipher),
    code,
    redirectUri: `${url.origin}/api/oauth/callback`,
    verifier: parsed.state.verifier,
  });
  if ("error" in token) return failed(token.error);
  await prisma.oAuthToken.upsert({
    where: { userId_connectorId: { userId: parsed.state.userId, connectorId: parsed.state.connectorId } },
    update: {
      accessCipher: encryptSecret(token.accessToken),
      refreshCipher: token.refreshToken ? encryptSecret(token.refreshToken) : "",
      expiresAt: token.expiresAt ? new Date(token.expiresAt) : null,
      scope: token.scope,
      accountLabel: token.account,
      status: "connected",
    },
    create: {
      userId: parsed.state.userId,
      connectorId: parsed.state.connectorId,
      accessCipher: encryptSecret(token.accessToken),
      refreshCipher: token.refreshToken ? encryptSecret(token.refreshToken) : "",
      expiresAt: token.expiresAt ? new Date(token.expiresAt) : null,
      scope: token.scope,
      accountLabel: token.account,
    },
  });
  return NextResponse.redirect(new URL("/settings/connectors", url.origin));
}
