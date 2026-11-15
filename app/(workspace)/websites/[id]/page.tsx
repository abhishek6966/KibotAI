import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { jsonParse } from "@/lib/utils";
import { WebsiteIde } from "@/components/studios/website-studio";
import type { SiteQuestion } from "@/lib/sites/generate";

export default async function WebsitePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const site = await prisma.website.findFirst({ where: { id, userId: user.id } });
  if (!site) notFound();
  return (
    <WebsiteIde
      site={{
        id: site.id,
        name: site.name,
        slug: site.slug,
        brief: site.brief,
        status: site.status,
        questions: jsonParse<SiteQuestion[]>(site.questionsJson, []),
        answers: jsonParse(site.answersJson, {}),
        files: jsonParse(site.filesJson, {}),
        awake: site.awake,
        published: site.published,
        warnings: jsonParse(site.warningsJson, []),
        versions: jsonParse(site.versionsJson, []),
        seoTitle: site.seoTitle,
        seoDescription: site.seoDescription,
        hideBadge: site.hideBadge,
        customDomain: site.customDomain,
        visits: jsonParse(site.visitsJson, []),
        stagingUrl: `/s/${site.slug}`,
      }}
    />
  );
}
