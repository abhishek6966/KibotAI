import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { ensureSearch } from "@/lib/server/memory";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();

  try {
    const { id } = await params;
    await ensureSearch();
    const indexedChats = await prisma.searchDoc.findMany({
      where: { userId: user.id, kind: "chat", refId: id },
      select: { id: true },
    });
    const deleted = await prisma.$transaction(async (tx) => {
      const conversations = await tx.conversation.deleteMany({ where: { id, userId: user.id } });
      if (!conversations.count) return 0;
      await tx.searchDoc.deleteMany({ where: { userId: user.id, kind: "chat", refId: id } });
      for (const document of indexedChats) {
        await tx.$executeRawUnsafe("DELETE FROM search_fts WHERE docId = ?", document.id);
      }
      return conversations.count;
    });
    if (!deleted) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    return NextResponse.json({ deleted });
  } catch (error) {
    return fail(error, 500);
  }
}
