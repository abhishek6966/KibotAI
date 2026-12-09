import "server-only";
import { compare, hash } from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

export const SESSION_COOKIE = "kibotai_session";
export const ACCOUNTS_COOKIE = "kibotai_accounts";

function authSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string) {
  return hash(password, 10);
}

export async function checkPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}

export function isDesktopApp(env: NodeJS.ProcessEnv = process.env) {
  return env.KIBOTAI_DESKTOP === "1";
}

export function sessionDays(remember: boolean, env: NodeJS.ProcessEnv = process.env) {
  if (isDesktopApp(env)) return 90;
  return remember ? 90 : 14;
}

export function sessionCookieSecure(env: NodeJS.ProcessEnv = process.env) {
  if (isDesktopApp(env)) return false;
  return env.NODE_ENV === "production" || env.HOSTED === "true" || env.HOSTED === "1";
}

export async function signSession(userId: string, days = 14) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${days}d`)
    .sign(authSecret());
}

export async function signAccountToken(user: { id: string; name: string; email: string }) {
  return new SignJWT({ sub: user.id, name: user.name, email: user.email, kind: "account" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("90d")
    .sign(authSecret());
}

export async function readAccountTokens(raw: string | undefined) {
  if (!raw) return [] as { token: string; id: string; name: string; email: string }[];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const accounts: { token: string; id: string; name: string; email: string }[] = [];
  for (const token of list) {
    if (typeof token !== "string") continue;
    try {
      const { payload } = await jwtVerify(token, authSecret());
      if (payload.kind !== "account" || typeof payload.sub !== "string") continue;
      accounts.push({
        token,
        id: payload.sub,
        name: typeof payload.name === "string" ? payload.name : "",
        email: typeof payload.email === "string" ? payload.email : "",
      });
    } catch {
      /* expired or signed with an older secret */
    }
  }
  return accounts;
}

export async function readSession(): Promise<{ userId: string } | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, authSecret());
    return typeof payload.sub === "string" ? { userId: payload.sub } : null;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const session = await readSession();
  if (!session) redirect("/login");
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) redirect("/login");
  return user;
}

export async function currentUser() {
  const session = await readSession();
  if (!session) return null;
  return prisma.user.findUnique({ where: { id: session.userId } });
}

export function sessionCookieOptions(days = sessionDays(false)) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: sessionCookieSecure(),
    path: "/",
    maxAge: 60 * 60 * 24 * days,
  };
}
