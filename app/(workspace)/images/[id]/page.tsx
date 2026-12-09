import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { jsonParse } from "@/lib/utils";
import { parseVersion } from "@/lib/images/library-index";
import { ImageDetail } from "@/components/studios/image-thread";
import type { ImageThreadMeta } from "@/lib/images/thread";

export default async function ImagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const item = await prisma.libraryItem.findFirst({ where: { userId: user.id, OR: [{ id }, { refId: id }] } });
  if (!item) notFound();
  const href = item.href.startsWith("/images/") ? item.href : `/images/${item.refId || item.id}`;
  const family = await prisma.libraryItem.findMany({ where: { userId: user.id, kind: "image", href }, orderBy: { createdAt: "asc" } });
  const items = family.length ? family : [item];
  const meta = jsonParse<ImageThreadMeta>(item.metaJson, {});
  const versions = items.map((row) => parseVersion(jsonParse(row.metaJson, {}), { id: row.refId || row.id, title: row.title, preview: row.preview, createdAt: row.createdAt.toISOString() }));
  return (
    <ImageDetail
      initial={{
        id: item.id,
        title: item.title,
        preview: item.preview,
        prompt: meta.prompt || item.title,
        activeVersionId: meta.activeVersionId || versions.at(-1)?.id,
        versions,
        thread: meta.thread ?? [],
      }}
    />
  );
}
