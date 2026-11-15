import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SlidesHome } from "@/components/studios/slides-studio";

export default async function SlidesPage({ searchParams }: { searchParams: Promise<{ prompt?: string }> }) {
  const user = await requireUser();
  const { prompt } = await searchParams;
  const decks = await prisma.deck.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" }, take: 12, select: { id: true, title: true } });
  return <SlidesHome prompt={prompt} decks={decks} />;
}
