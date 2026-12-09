import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { draftDocument } from "@/lib/docs/export";
import { completeChat } from "@/lib/providers/chat";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { chooseModel, loadKeys, recordUsage } from "@/lib/server/store";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

const schema = z.object({ prompt: z.string().trim().min(1).max(8000) });

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const items = await prisma.document.findMany({ where: { userId: user.id }, orderBy: { activityAt: "desc" }, take: 40 });
  return NextResponse.json({
    items: items.map((item) => ({ id: item.id, title: item.title, href: `/documents/${item.id}`, updatedAt: item.updatedAt.toISOString() })),
  });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const routed = skillsForRequest(request, "docs", body.prompt);
    void auditSkills(user.id, "docs", routed.skills.map((skill) => skill.id));
    const draft = draftDocument(body.prompt);
    let markdown = draft.markdown;
    const choice = await chooseModel(user, body.prompt, null);
    const keys = await loadKeys(user.id);
    const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
    if (choice.primary && key) {
      try {
        const result = await completeChat({
          provider: choice.primary.provider,
          modelId: choice.primary.modelId,
          key,
          messages: [
            { role: "system", content: `Write a concise document in markdown. Use one H1 and a few H2 sections. No preamble.\n${routed.guidance}` },
            { role: "user", content: body.prompt },
          ],
        });
        if (result.text.trim().startsWith("#")) markdown = result.text.trim();
        await recordUsage({ userId: user.id, provider: choice.primary.provider, modelId: choice.primary.modelId, useCase: "documents", promptTokens: result.promptTokens, completionTokens: result.completionTokens });
      } catch {
        markdown = draft.markdown;
      }
    }
    const doc = await prisma.document.create({
      data: { userId: user.id, title: draft.title, prompt: body.prompt, markdown },
    });
    await prisma.libraryItem.create({
      data: { userId: user.id, kind: "doc", title: doc.title, href: `/documents/${doc.id}`, refId: doc.id },
    });
    return NextResponse.json({ id: doc.id, title: doc.title, markdown, skills: routed.chips });
  } catch (error) {
    return fail(error);
  }
}
