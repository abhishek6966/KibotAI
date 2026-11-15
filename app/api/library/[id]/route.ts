import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { removeMedia } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const item = await prisma.libraryItem.findFirst({ where: { id, userId: user.id } });
    if (!item) return fail(new Error("That library item is gone."), 404);
    if (item.sample) return fail(new Error("Sample items stay in the library."));
    const meta = jsonParse<{ path?: string }>(item.metaJson, {});
    if (meta.path) await removeMedia(meta.path);
    await prisma.libraryItem.delete({ where: { id: item.id } });
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
