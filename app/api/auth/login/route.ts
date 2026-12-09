import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ACCOUNTS_COOKIE, SESSION_COOKIE, checkPassword, readAccountTokens, sessionCookieOptions, sessionDays, signAccountToken, signSession } from "@/lib/auth";
import { fail } from "@/lib/server/http";
import { authLimiter, clientIp } from "@/lib/auth/rate-limit";

const schema = z.object({
  email: z.string().trim().min(3).max(160),
  password: z.string().min(1).max(200),
  remember: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    if (!authLimiter(`${clientIp(request)}:login`)) return NextResponse.json({ error: "Too many sign-in attempts. Wait a few minutes." }, { status: 429 });
    const body = schema.parse(await request.json());
    const email = body.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
    }
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await checkPassword(body.password, user.passwordHash))) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    const days = sessionDays(Boolean(body.remember));
    const token = await signSession(user.id, days);
    const response = NextResponse.json({ id: user.id, name: user.name, email: user.email, onboarded: user.onboarded });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(days));
    if (body.remember || process.env.KIBOTAI_DESKTOP === "1") {
      const jar = await cookies();
      const current = await readAccountTokens(jar.get(ACCOUNTS_COOKIE)?.value);
      const account = await signAccountToken({ id: user.id, name: user.name, email: user.email });
      const tokens = [account, ...current.filter((item) => item.id !== user.id).map((item) => item.token)].slice(0, 8);
      response.cookies.set(ACCOUNTS_COOKIE, JSON.stringify(tokens), sessionCookieOptions(90));
    }
    return response;
  } catch (error) {
    return fail(error);
  }
}
