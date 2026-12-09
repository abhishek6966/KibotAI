import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { siteToZip, type SiteQuestion } from "@/lib/sites/generate";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";

async function owned(userId: string, id: string) {
  return prisma.website.findFirst({ where: { id, userId } });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const site = await owned(user.id, id);
  if (!site) return NextResponse.json({ error: "Site not found." }, { status: 404 });
  return NextResponse.json(serialize(site));
}

const patch = z.object({
  answers: z.record(z.string(), z.string()).optional(),
  files: z.record(z.string(), z.string()).optional(),
  seoTitle: z.string().max(120).optional(),
  seoDescription: z.string().max(300).optional(),
  hideBadge: z.boolean().optional(),
  customDomain: z.string().max(180).optional(),
  name: z.string().max(80).optional(),
  awake: z.boolean().optional(),
  published: z.boolean().optional(),
  restoreVersion: z.string().optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const site = await owned(user.id, id);
    if (!site) return NextResponse.json({ error: "Site not found." }, { status: 404 });
    const body = patch.parse(await request.json());
    let filesJson = site.filesJson;
    let versionsJson = site.versionsJson;
    if (body.files) {
      const versions = jsonParse<{ id: string; label: string; createdAt: string; files: Record<string, string> }[]>(site.versionsJson, []);
      versions.unshift({ id: crypto.randomUUID(), label: "Before edit", createdAt: new Date().toISOString(), files: jsonParse(site.filesJson, {}) });
      versionsJson = JSON.stringify(versions.slice(0, 20));
      filesJson = JSON.stringify(body.files);
    }
    if (body.restoreVersion) {
      const versions = jsonParse<{ id: string; files: Record<string, string> }[]>(site.versionsJson, []);
      const version = versions.find((item) => item.id === body.restoreVersion);
      if (!version) return NextResponse.json({ error: "Version not found." }, { status: 404 });
      filesJson = JSON.stringify(version.files);
    }
    const updated = await prisma.website.update({
      where: { id },
      data: {
        answersJson: body.answers ? JSON.stringify(body.answers) : site.answersJson,
        filesJson,
        versionsJson,
        seoTitle: body.seoTitle ?? site.seoTitle,
        seoDescription: body.seoDescription ?? site.seoDescription,
        hideBadge: body.hideBadge ?? site.hideBadge,
        customDomain: body.customDomain ?? site.customDomain,
        name: body.name ?? site.name,
        awake: body.awake ?? site.awake,
        published: body.published ?? site.published,
        activityAt: new Date(),
      },
    });
    return NextResponse.json(serialize(updated));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const site = await owned(user.id, id);
  if (!site) return NextResponse.json({ error: "Site not found." }, { status: 404 });
  await prisma.website.delete({ where: { id } });
  await prisma.libraryItem.deleteMany({ where: { userId: user.id, refId: id } });
  return NextResponse.json({ ok: true });
}

async function serialize(site: {
  id: string;
  name: string;
  slug: string;
  brief: string;
  status: string;
  filesJson: string;
  versionsJson: string;
  answersJson: string;
  questionsJson: string;
  logJson: string;
  warningsJson: string;
  seoTitle: string;
  seoDescription: string;
  hideBadge: boolean;
  published: boolean;
  awake: boolean;
  visitsJson: string;
  customDomain: string;
  activityAt: Date;
}) {
  return {
    id: site.id,
    name: site.name,
    slug: site.slug,
    brief: site.brief,
    status: site.status,
    files: jsonParse<Record<string, string>>(site.filesJson, {}),
    versions: jsonParse<{ id: string; label: string; createdAt: string }[]>(site.versionsJson, []).map(({ id, label, createdAt }) => ({ id, label, createdAt })),
    answers: jsonParse<Record<string, string>>(site.answersJson, {}),
    questions: jsonParse<SiteQuestion[]>(site.questionsJson, []),
    log: jsonParse(site.logJson, []),
    warnings: jsonParse<string[]>(site.warningsJson, []),
    seoTitle: site.seoTitle,
    seoDescription: site.seoDescription,
    hideBadge: site.hideBadge,
    published: site.published,
    awake: site.awake,
    visits: jsonParse<{ day: string; count: number }[]>(site.visitsJson, []),
    customDomain: site.customDomain,
    activityAt: site.activityAt.toISOString(),
    stagingUrl: `/s/${site.slug}`,
  };
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const site = await owned(user.id, id);
  if (!site) return NextResponse.json({ error: "Site not found." }, { status: 404 });
  const url = new URL(request.url);
  if (url.pathname.endsWith("/zip")) {
    const files = jsonParse<Record<string, string>>(site.filesJson, {});
    const bytes = await siteToZip(files);
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${site.slug}.zip"` },
    });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 404 });
}
