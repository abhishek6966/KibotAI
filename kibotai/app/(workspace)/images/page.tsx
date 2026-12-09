import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ImageStudio } from "@/components/studios/image-studio";

export default async function ImagesPage({ searchParams }: { searchParams: Promise<{ prompt?: string }> }) {
  const user = await requireUser();
  const { prompt } = await searchParams;
  const items = await prisma.libraryItem.findMany({ where: { userId: user.id, kind: "image" }, orderBy: { activityAt: "desc" }, take: 12 });
  return <ImageStudio prompt={prompt} items={items.map((item) => ({ id: item.id, title: item.title, preview: item.preview, sample: item.sample }))} />;
}
