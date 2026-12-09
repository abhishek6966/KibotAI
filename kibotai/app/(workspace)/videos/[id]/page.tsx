import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { jsonParse } from "@/lib/utils";
import { VideoEditor } from "@/components/studios/video-editor";

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const item = await prisma.libraryItem.findFirst({ where: { userId: user.id, OR: [{ id }, { refId: id }], kind: "video" } });
  if (!item) notFound();
  const meta = jsonParse<{ model?: string; seconds?: number }>(item.metaJson, {});
  return <VideoEditor title={item.title} src={item.preview ?? ""} model={meta.model ?? "Video model"} seconds={meta.seconds ?? 5} />;
}
