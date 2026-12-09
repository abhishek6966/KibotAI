import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, hashPassword, sessionCookieOptions, signSession } from "@/lib/auth";
import { fail } from "@/lib/server/http";
import { authLimiter, clientIp } from "@/lib/auth/rate-limit";
import { signupEnabled } from "@/lib/runtime/hosted";

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().min(3).max(160),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  try {
    if (!signupEnabled()) return NextResponse.json({ error: "Signup is closed." }, { status: 403 });
    if (!authLimiter(`${clientIp(request)}:signup`)) return NextResponse.json({ error: "Too many signup attempts. Wait a few minutes." }, { status: 429 });
    const body = schema.parse(await request.json());
    const email = body.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
    const user = await prisma.user.create({
      data: { name: body.name, email, passwordHash: await hashPassword(body.password), plan: "Free", allowance: 500_000 },
    });
    const token = await signSession(user.id);
    const response = NextResponse.json({ id: user.id, name: user.name, onboarded: false });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return response;
  } catch (error) {
    return fail(error);
  }
}
