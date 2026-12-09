import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { filesOf, siteResponse } from "@/lib/sites/serve";

export async function GET(_request: Request, context: { params: Promise<{ id: string; path?: string[] }> }) {
  const user = await currentUser();
  if (!user) return new Response("Sign in to preview.", { status: 401 });
  const { id, path } = await context.params;
  const site = await prisma.website.findFirst({ where: { id, userId: user.id } });
  if (!site) return new Response("Not found", { status: 404 });
  if (!site.awake) return new Response("Preview is paused.", { status: 409 });
  return siteResponse(filesOf(site.filesJson), path);
}
