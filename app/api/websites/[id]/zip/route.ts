import { prisma } from "@/lib/db";
import { siteToZip } from "@/lib/sites/generate";
import { apiUser, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const site = await prisma.website.findFirst({ where: { id, userId: user.id } });
  if (!site) return new Response("Not found", { status: 404 });
  const files = jsonParse<Record<string, string>>(site.filesJson, {});
  const bytes = await siteToZip(files);
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${site.slug}.zip"` },
  });
}
