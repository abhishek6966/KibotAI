import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkPassword, hashPassword } from "@/lib/auth";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { publicUser, tokensUsed } from "@/lib/server/store";

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const used = await tokensUsed(user.id);
  const events = await prisma.usageEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 40 });
  return NextResponse.json({
    user: publicUser(user, used),
    events: events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
  });
}

const schema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  onboarded: z.boolean().optional(),
  currentPassword: z.string().optional(),
  nextPassword: z.string().min(8).max(200).optional(),
});

export async function PATCH(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    if (body.nextPassword) {
      if (!body.currentPassword || !(await checkPassword(body.currentPassword, user.passwordHash))) {
        return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
      }
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: body.name ?? user.name,
        onboarded: body.onboarded ?? user.onboarded,
        passwordHash: body.nextPassword ? await hashPassword(body.nextPassword) : user.passwordHash,
      },
    });
    return NextResponse.json({ user: publicUser(updated, await tokensUsed(updated.id)) });
  } catch (error) {
    return fail(error);
  }
}
