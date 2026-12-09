import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ImageEditor } from "@/components/studios/image-editor";

export default async function EditImagePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const item = await prisma.libraryItem.findFirst({ where: { userId: user.id, OR: [{ id }, { refId: id }] } });
  if (!item?.preview) notFound();
  return <ImageEditor id={item.refId || item.id} title={item.title} src={item.preview} />;
}
