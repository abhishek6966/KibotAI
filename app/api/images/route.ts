import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { bestModel } from "@/lib/providers/assign";
import { generateImage } from "@/lib/providers/images";
import { ProviderError } from "@/lib/providers/types";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, loadModels, modelByRef, recordUsage, saveMedia } from "@/lib/server/store";
import { estimateTokens, uid } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { mockRequested, tinyPng } from "@/lib/server/mock-media";

const schema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  ratio: z.string().optional(),
  count: z.number().int().min(1).max(4).optional(),
  modelRef: z.string().optional(),
});

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    if (mockRequested(request)) {
      const id = uid();
      const relative = await saveMedia(user.id, id, "png", tinyPng());
      const item = await prisma.libraryItem.create({
        data: { userId: user.id, kind: "image", title: body.prompt.slice(0, 80), href: `/images/${id}`, preview: `/api/media/${id}`, refId: id, metaJson: JSON.stringify({ path: relative, mime: "image/png", model: "mock", ratio: body.ratio ?? "1:1" }) },
      });
      return NextResponse.json({ items: [{ id: item.id, title: item.title, preview: item.preview, model: "mock" }] });
    }
    const models = await loadModels(user.id);
    const keys = await loadKeys(user.id);
    const model = body.modelRef && body.modelRef !== "auto" ? await modelByRef(user.id, body.modelRef) : bestModel(models, "images");
    if (!model || !model.capabilities.includes("image")) {
      return NextResponse.json({ error: "Add a key that supports image generation.", code: "no_image_model" }, { status: 400 });
    }
    const key = keys.get(model.provider);
    if (!key) return NextResponse.json({ error: "The image model’s key is missing.", code: "no_image_model" }, { status: 400 });
    const count = body.count ?? 1;
    const items = [];
    for (let index = 0; index < count; index += 1) {
      const file = await generateImage({ provider: model.provider, modelId: model.modelId, key, prompt: body.prompt, ratio: body.ratio });
      const id = uid();
      const relative = await saveMedia(user.id, id, extForMime(file.mime), file.bytes);
      const item = await prisma.libraryItem.create({
        data: {
          userId: user.id,
          kind: "image",
          title: body.prompt.slice(0, 80),
          href: `/images/${id}`,
          preview: `/api/media/${id}`,
          refId: id,
          metaJson: JSON.stringify({ path: relative, mime: file.mime, model: model.displayName, ratio: body.ratio ?? "1:1" }),
        },
      });
      items.push({ id: item.id, title: item.title, preview: item.preview, model: model.displayName });
    }
    await recordUsage({
      userId: user.id,
      provider: model.provider,
      modelId: model.modelId,
      useCase: "images",
      promptTokens: estimateTokens(body.prompt) * count,
      completionTokens: 1000 * count,
    });
    const routed = skillsForRequest(request, "image", body.prompt);
    void auditSkills(user.id, "image", routed.skills.map((skill) => skill.id));
    return NextResponse.json({ items, skills: routed.chips });
  } catch (error) {
    if (error instanceof ProviderError && error.provider === "google" && /api key not valid|invalid api key/i.test(error.message)) {
      return NextResponse.json(
        { error: "Google Gemini rejected its saved API key. Replace it in Settings > API keys, then retry.", code: "invalid_key", provider: "google" },
        { status: error.status || 400 },
      );
    }
    return fail(error);
  }
}
