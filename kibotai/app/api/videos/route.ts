import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { bestModel } from "@/lib/providers/assign";
import { generateVideo } from "@/lib/providers/video";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, loadModels, modelByRef, recordUsage, saveMedia } from "@/lib/server/store";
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

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const models = await loadModels(user.id);
    const model = body.modelRef && body.modelRef !== "auto" ? await modelByRef(user.id, body.modelRef) : bestModel(models, "video");
    if (!model || !model.capabilities.includes("video")) {
      return NextResponse.json({ error: "Add a key that supports video, such as Google Gemini with Veo or OpenAI with Sora.", code: "no_video_model" }, { status: 400 });
    }
    const keys = await loadKeys(user.id);
    const key = keys.get(model.provider);
    if (!key) return NextResponse.json({ error: "The video model’s key is missing.", code: "no_video_model" }, { status: 400 });
    const file = await generateVideo({
      provider: model.provider,
      modelId: model.modelId,
      key,
      prompt: body.prompt,
      seconds: body.seconds ?? 5,
      ratio: body.ratio,
      quality: body.quality,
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
        metaJson: JSON.stringify({ path: relative, mime: file.mime, model: model.displayName, seconds: body.seconds ?? 5, ratio: body.ratio ?? "16:9", quality: body.quality ?? "480P" }),
      },
    });
    const tokens = videoTokenEstimate(body.seconds ?? 5, body.quality ?? "480P", body.audio !== false);
    await recordUsage({ userId: user.id, provider: model.provider, modelId: model.modelId, useCase: "video", promptTokens: tokens, completionTokens: 0 });
    const routed = skillsForRequest(request, "video", body.prompt);
    void auditSkills(user.id, "video", routed.skills.map((skill) => skill.id));
    return NextResponse.json({ id: item.id, preview: item.preview, href: item.href, model: model.displayName, tokens, skills: routed.chips });
  } catch (error) {
    return fail(error);
  }
}
