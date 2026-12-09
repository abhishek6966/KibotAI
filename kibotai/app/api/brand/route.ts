import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { parseBrand, type BrandKit } from "@/lib/slides/deck-pro";

const schema = z.object({
  name: z.string().trim().min(1).max(40),
  logo: z.string().max(200000).optional(),
  colors: z.object({ bg: z.string().max(16), ink: z.string().max(16), accent: z.string().max(16) }),
  fonts: z.object({ display: z.string().max(80), body: z.string().max(80) }),
});

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  return NextResponse.json({ brand: parseBrand(user.brandJson) });
}

export async function PUT(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json()) satisfies BrandKit;
    await prisma.user.update({ where: { id: user.id }, data: { brandJson: JSON.stringify(body) } });
    return NextResponse.json({ brand: body });
  } catch (error) {
    return fail(error);
  }
}
