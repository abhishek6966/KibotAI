import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { providerFor, revokeToken } from "@/lib/oauth/flow";

const schema = z.object({ connectorId: z.string().min(1).max(40) });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const provider = providerFor(body.connectorId);
    const row = await prisma.oAuthToken.findUnique({ where: { userId_connectorId: { userId: user.id, connectorId: body.connectorId } } });
    if (provider && row) await revokeToken(provider, decryptSecret(row.accessCipher)).catch(() => undefined);
    if (row) await prisma.oAuthToken.delete({ where: { id: row.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
