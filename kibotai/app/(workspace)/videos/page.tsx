import { requireUser } from "@/lib/auth";
import { tokensUsed } from "@/lib/server/store";
import { VideoStudio } from "@/components/studios/video-studio";

export default async function VideosPage({ searchParams }: { searchParams: Promise<{ prompt?: string }> }) {
  const user = await requireUser();
  const { prompt } = await searchParams;
  const used = await tokensUsed(user.id);
  return <VideoStudio prompt={prompt} allowance={user.allowance} used={used} />;
}
