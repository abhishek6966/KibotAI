import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { questionsFor, siteName } from "@/lib/sites/generate";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { slugify, uid } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

const schema = z.object({
  brief: z.string().trim().min(1).max(4000),
  images: z.array(z.string().max(500_000)).max(4).optional(),
});

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const items = await prisma.website.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" }, take: 40 });
  return NextResponse.json({ items: items.map((item) => ({ id: item.id, name: item.name, href: `/websites/${item.id}`, status: item.status })) });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const name = siteName(body.brief);
    let slug = slugify(name);
    const clash = await prisma.website.findUnique({ where: { slug } });
    if (clash) slug = `${slug}-${uid().slice(0, 4)}`;
    const questions = questionsFor(body.brief);
    const site = await prisma.website.create({
      data: {
        userId: user.id,
        name,
        slug,
        brief: body.brief,
        status: "clarifying",
        questionsJson: JSON.stringify(questions),
        logJson: JSON.stringify([
          { type: "user", text: body.brief, images: body.images ?? [] },
          { type: "thought", text: "The first screen has to do one job. The questions below pin that down before any files are written." },
          { type: "waiting" },
        ]),
      },
    });
    await prisma.libraryItem.create({
      data: { userId: user.id, kind: "site", title: name, href: `/websites/${site.id}`, refId: site.id },
    });
    const routed = skillsForRequest(request, "websites", body.brief);
    void auditSkills(user.id, "websites", routed.skills.map((skill) => skill.id));
    return NextResponse.json({ id: site.id, name, slug, questions, skills: routed.chips });
  } catch (error) {
    return fail(error);
  }
}
