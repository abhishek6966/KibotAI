import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ACCOUNTS_COOKIE, SESSION_COOKIE, readAccountTokens, sessionCookieOptions, sessionDays, signAccountToken, signSession } from "@/lib/auth";
import { cookies } from "next/headers";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/home";
  return value;
}

/** Desktop is single-user. A missing session signs in the local owner and never asks for a password. */
export async function GET(request: Request) {
  if (process.env.KIBOTAI_DESKTOP !== "1") return NextResponse.json({ error: "Not the desktop app." }, { status: 404 });
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!user) return NextResponse.json({ error: "The local owner is not in the database yet." }, { status: 500 });
  const days = sessionDays(true);
  const url = new URL(request.url);
  const response = NextResponse.redirect(new URL(safeNext(url.searchParams.get("next")), request.url));
  response.cookies.set(SESSION_COOKIE, await signSession(user.id, days), sessionCookieOptions(days));
  const jar = await cookies();
  const current = await readAccountTokens(jar.get(ACCOUNTS_COOKIE)?.value);
  if (!current.some((account) => account.id === user.id)) {
    const account = await signAccountToken({ id: user.id, name: user.name, email: user.email });
    response.cookies.set(ACCOUNTS_COOKIE, JSON.stringify([account, ...current.map((item) => item.token)].slice(0, 8)), sessionCookieOptions(90));
  }
  return response;
}
