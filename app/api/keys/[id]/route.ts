import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const key = await prisma.apiKey.findFirst({ where: { id, userId: user.id } });
    if (!key) return NextResponse.json({ error: "Key not found." }, { status: 404 });
    await prisma.cachedModel.deleteMany({ where: { userId: user.id, provider: key.provider } });
    await prisma.apiKey.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
