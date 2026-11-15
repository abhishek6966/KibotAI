import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { markdownToDocx, markdownToPdf } from "@/lib/docs/export";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const doc = await prisma.document.findFirst({ where: { id, userId: user.id } });
  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const format = new URL(request.url).searchParams.get("format");
  if (format === "docx") {
    const bytes = await markdownToDocx(doc.markdown);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${doc.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.docx"`,
      },
    });
  }
  if (format === "pdf") {
    const bytes = await markdownToPdf(doc.markdown);
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${doc.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf"` },
    });
  }
  return NextResponse.json({ id: doc.id, title: doc.title, prompt: doc.prompt, markdown: doc.markdown, updatedAt: doc.updatedAt.toISOString() });
}

const schema = z.object({ markdown: z.string().max(100_000).optional(), title: z.string().max(160).optional() });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const doc = await prisma.document.findFirst({ where: { id, userId: user.id } });
    if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
    const body = schema.parse(await request.json());
    const updated = await prisma.document.update({
      where: { id },
      data: { markdown: body.markdown ?? doc.markdown, title: body.title ?? doc.title, activityAt: new Date() },
    });
    return NextResponse.json({ id: updated.id, title: updated.title, markdown: updated.markdown });
  } catch (error) {
    return fail(error);
  }
}
