import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { ensureSearch } from "@/lib/server/memory";

export const dynamic = "force-dynamic";

export async function DELETE() {
  const user = await apiUser();
  if (!user) return unauthorized();

  try {
    await ensureSearch();
    const indexedChats = await prisma.searchDoc.findMany({
      where: { userId: user.id, kind: "chat" },
      select: { id: true },
    });
    const deleted = await prisma.$transaction(async (tx) => {
      const conversations = await tx.conversation.deleteMany({ where: { userId: user.id } });
      await tx.searchDoc.deleteMany({ where: { userId: user.id, kind: "chat" } });
      for (const document of indexedChats) {
        await tx.$executeRawUnsafe("DELETE FROM search_fts WHERE docId = ?", document.id);
      }
      return conversations.count;
    });

    return NextResponse.json({ deleted });
  } catch (error) {
    return fail(error, 500);
  }
}
