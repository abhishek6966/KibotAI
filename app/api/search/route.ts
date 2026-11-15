import { NextResponse } from "next/server";
import { apiUser, unauthorized } from "@/lib/server/http";
import { searchMemory } from "@/lib/server/memory";

export async function GET(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const hits = await searchMemory(user.id, query);
  return NextResponse.json({ hits });
}
