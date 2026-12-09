import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, saveMedia } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const item = await prisma.libraryItem.findFirst({ where: { userId: user.id, OR: [{ id }, { refId: id }] } });
    if (!item) return NextResponse.json({ error: "Image not found." }, { status: 404 });
    const form = await request.formData();
    const image = form.get("image");
    const project = String(form.get("project") ?? "{}");
    if (!(image instanceof File)) return NextResponse.json({ error: "Add the flattened image." }, { status: 400 });
    const bytes = Buffer.from(await image.arrayBuffer());
    const mime = image.type || "image/png";
    const mediaId = item.refId || item.id;
    const relative = await saveMedia(user.id, mediaId, extForMime(mime), bytes);
    const meta = jsonParse<Record<string, unknown>>(item.metaJson, {});
    await prisma.libraryItem.update({
      where: { id: item.id },
      data: {
        activityAt: new Date(),
        preview: `/api/media/${mediaId}`,
        href: `/images/${mediaId}`,
        metaJson: JSON.stringify({ ...meta, path: relative, mime, project: jsonParse(project, {}), savedAt: new Date().toISOString() }),
      },
    });
    const href = `/images/${mediaId}/edit`;
    return NextResponse.json({ id: item.id, href, preview: `/api/media/${mediaId}` });
  } catch (error) {
    return fail(error);
  }
}
