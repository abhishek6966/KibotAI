import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { publicUser, tokensUsed } from "@/lib/server/store";
import { HomeChat } from "@/components/chat/home-chat";

export default async function HomePage() {
  const user = await requireUser();
  const [used, keys] = await Promise.all([tokensUsed(user.id), prisma.apiKey.count({ where: { userId: user.id } })]);
  return <HomeChat user={publicUser(user, used)} hasKeys={keys > 0} />;
}
