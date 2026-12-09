import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateVideoChain, videoNeededKeys } from "@/lib/providers/video-chain";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, modelByRef, recordUsage, saveMedia } from "@/lib/server/store";
import { uid, videoTokenEstimate } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";

const schema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  seconds: z.number().int().min(2).max(12).optional(),
  ratio: z.string().optional(),
  quality: z.string().optional(),
  modelRef: z.string().optional(),
  audio: z.boolean().optional(),
});

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const keys = await loadKeys(user.id);
  const needed = videoNeededKeys(keys);
  return NextResponse.json({
    ready: needed.have.length > 0,
    providers: needed.have.map((item) => item.provider),
    missing: needed.missing,
  });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const keys = await loadKeys(user.id);
    const selected = body.modelRef && body.modelRef !== "auto" ? await modelByRef(user.id, body.modelRef) : null;
    const preferred = selected ? { provider: selected.provider, modelId: selected.modelId } : null;
    const file = await generateVideoChain({
      prompt: body.prompt,
      seconds: body.seconds ?? 5,
      ratio: body.ratio,
      quality: body.quality ?? "720P",
      preferred,
      keys,
      signal: request.signal,
    });
    const id = uid();
    const relative = await saveMedia(user.id, id, extForMime(file.mime), file.bytes);
    const item = await prisma.libraryItem.create({
      data: {
        userId: user.id,
        kind: "video",
        title: body.prompt.slice(0, 80),
        href: `/videos/${id}`,
        preview: `/api/media/${id}`,
        refId: id,
        metaJson: JSON.stringify({
          path: relative,
          mime: file.mime,
          model: file.modelId,
          provider: file.provider,
          seconds: body.seconds ?? 5,
          ratio: body.ratio ?? "16:9",
          quality: body.quality ?? "720P",
        }),
      },
    });
    const tokens = videoTokenEstimate(body.seconds ?? 5, body.quality ?? "720P", body.audio !== false);
    await recordUsage({ userId: user.id, provider: file.provider, modelId: file.modelId, useCase: "video", promptTokens: tokens, completionTokens: 0 });
    const routed = skillsForRequest(request, "video", body.prompt);
    void auditSkills(user.id, "video", routed.skills.map((skill) => skill.id));
    return NextResponse.json({ id: item.id, preview: item.preview, href: item.href, model: file.modelId, provider: file.provider, tokens, skills: routed.chips });
  } catch (error) {
    return fail(error);
  }
}
