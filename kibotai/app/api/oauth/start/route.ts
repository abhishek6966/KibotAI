import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { authorizeUrl, codeVerifier, providerFor, signState } from "@/lib/oauth/flow";

const schema = z.object({ connectorId: z.string().min(1).max(40) });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const provider = providerFor(body.connectorId);
    if (!provider) return fail(new Error("Unknown connector."));
    const app = await prisma.oAuthApp.findUnique({ where: { userId_provider: { userId: user.id, provider: provider.id } } });
    if (!app) return fail(new Error("Set up the client ID before connecting."));
    const secret = process.env.AUTH_SECRET;
    if (!secret) return fail(new Error("AUTH_SECRET is missing."));
    const verifier = codeVerifier();
    const state = signState({ userId: user.id, connectorId: body.connectorId, verifier, exp: Date.now() + 10 * 60_000 }, secret);
    const origin = new URL(request.url).origin;
    const url = authorizeUrl(provider, { clientId: app.clientId, redirectUri: `${origin}/api/oauth/callback`, state, verifier });
    return NextResponse.json({ url });
  } catch (error) {
    return fail(error);
  }
}
