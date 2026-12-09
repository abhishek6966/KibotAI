import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ACCOUNTS_COOKIE, SESSION_COOKIE, readAccountTokens, sessionCookieOptions, sessionDays, signSession } from "@/lib/auth";
import { fail } from "@/lib/server/http";

const schema = z.object({ userId: z.string().min(1).max(80) });

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const jar = await cookies();
    const accounts = await readAccountTokens(jar.get(ACCOUNTS_COOKIE)?.value);
    const known = accounts.find((account) => account.id === body.userId);
    if (!known) return NextResponse.json({ error: "Sign in with the password for that account." }, { status: 401 });
    const user = await prisma.user.findUnique({ where: { id: known.id } });
    if (!user) return NextResponse.json({ error: "That account is no longer on this device." }, { status: 401 });
    const days = sessionDays(true);
    const response = NextResponse.json({ id: user.id, name: user.name, email: user.email, onboarded: user.onboarded });
    response.cookies.set(SESSION_COOKIE, await signSession(user.id, days), sessionCookieOptions(days));
    return response;
  } catch (error) {
    return fail(error);
  }
}
