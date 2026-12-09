import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCOUNTS_COOKIE, readAccountTokens, sessionCookieOptions } from "@/lib/auth";
import { fail } from "@/lib/server/http";

const schema = z.object({ userId: z.string().min(1).max(80) });

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const jar = await cookies();
    const accounts = await readAccountTokens(jar.get(ACCOUNTS_COOKIE)?.value);
    const tokens = accounts.filter((account) => account.id !== body.userId).map((account) => account.token);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ACCOUNTS_COOKIE, JSON.stringify(tokens), sessionCookieOptions(90));
    return response;
  } catch (error) {
    return fail(error);
  }
}
