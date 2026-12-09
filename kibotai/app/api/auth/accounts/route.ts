import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCOUNTS_COOKIE, readAccountTokens } from "@/lib/auth";

export async function GET() {
  const jar = await cookies();
  const accounts = await readAccountTokens(jar.get(ACCOUNTS_COOKIE)?.value);
  return NextResponse.json({ accounts: accounts.map(({ id, name, email }) => ({ id, name, email })) });
}
