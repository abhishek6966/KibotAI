import { prisma } from "@/lib/db";
import { filesOf, recordVisit, siteResponse } from "@/lib/sites/serve";

export async function GET(_request: Request, context: { params: Promise<{ slug: string; path?: string[] }> }) {
  const { slug, path } = await context.params;
  const site = await prisma.website.findFirst({ where: { slug, published: true } });
  if (!site) return new Response("This site is not published.", { status: 404 });
  return siteResponse(filesOf(site.filesJson), path, () => recordVisit(site.id, site.visitsJson));
}
