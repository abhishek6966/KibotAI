import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { providerFor } from "@/lib/oauth/flow";

const schema = z.object({
  connectorId: z.string().min(1).max(40),
  clientId: z.string().trim().min(1).max(200),
  clientSecret: z.string().trim().min(1).max(400),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const provider = providerFor(body.connectorId);
    if (!provider) return fail(new Error("Unknown connector."));
    await prisma.oAuthApp.upsert({
      where: { userId_provider: { userId: user.id, provider: provider.id } },
      update: { clientId: body.clientId, secretCipher: encryptSecret(body.clientSecret) },
      create: { userId: user.id, provider: provider.id, clientId: body.clientId, secretCipher: encryptSecret(body.clientSecret) },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
