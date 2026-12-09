import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

const note = z.object({ title: z.string().max(80), kind: z.string().max(40).optional(), body: z.string().max(20000) });

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = note.parse(await request.json());
    const item = await prisma.libraryItem.create({
      data: { userId: user.id, kind: body.kind || "note", title: body.title, href: "/library", metaJson: JSON.stringify({ body: body.body }) },
    });
    return NextResponse.json({ id: item.id });
  } catch (error) {
    return fail(error);
  }
}

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const items = await prisma.libraryItem.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" }, take: 200 });
  return NextResponse.json({
    items: items.map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      href: item.href,
      preview: item.preview,
      meta: JSON.parse(item.metaJson || "{}") as Record<string, unknown>,
      createdAt: item.createdAt.toISOString(),
      sample: item.sample,
      activityAt: item.activityAt.toISOString(),
    })),
  });
}
