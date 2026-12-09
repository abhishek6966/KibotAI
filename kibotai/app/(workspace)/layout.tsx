import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { historyFor, publicUser, tokensUsed } from "@/lib/server/store";
import { startWorker } from "@/lib/worker";
import { Shell } from "@/components/shell/shell";

startWorker();

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.onboarded) redirect("/onboarding");
  const [used, history] = await Promise.all([tokensUsed(user.id), historyFor(user.id)]);
  return (
    <Shell user={publicUser(user, used)} history={history}>
      {children}
    </Shell>
  );
}
