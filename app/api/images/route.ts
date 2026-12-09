import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { bestModel } from "@/lib/providers/assign";
import { generateImageChecked } from "@/lib/providers/images";
import { applyStyle, enhanceImagePrompt } from "@/lib/providers/image-router";
import { ProviderError } from "@/lib/providers/types";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, loadModels, modelByRef, recordUsage, saveMedia } from "@/lib/server/store";
import { estimateTokens, uid } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import { mockRequested, tinyPng } from "@/lib/server/mock-media";

const schema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  ratio: z.string().optional(),
  count: z.number().int().min(1).max(4).optional(),
  modelRef: z.string().optional(),
  stream: z.boolean().optional(),
  seed: z.number().int().optional(),
  negative: z.string().max(500).optional(),
  style: z.string().max(40).optional(),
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
      const card = { error: "Add a key that supports image generation.", code: "no_image_model", title: "No image model on this key", detail: "Add an image-capable provider in Settings, then retry." };
      if (body.stream) return sseStream(async (send) => { send({ type: "error", ...card }); }, request.signal);
      return NextResponse.json(card, { status: 400 });
    }
    const key = keys.get(model.provider);
    if (!key) {
      const card = { error: "The image model’s key is missing.", code: "no_image_model", title: "Image key missing", detail: "Reconnect the provider in Settings." };
      if (body.stream) return sseStream(async (send) => { send({ type: "error", ...card }); }, request.signal);
      return NextResponse.json(card, { status: 400 });
    }
    const count = body.count ?? 1;
    const routed = skillsForRequest(request, "image", body.prompt);
    void auditSkills(user.id, "image", routed.skills.map((skill) => skill.id));
    const produce = async (onStatus?: (message: string) => void) => {
      const made = [];
      for (let index = 0; index < count; index += 1) {
        onStatus?.("Reading the prompt");
        const file = await generateImageChecked({ provider: model.provider, modelId: model.modelId, key, prompt: applyStyle(enhanceImagePrompt(body.prompt), body.style), ratio: body.ratio, seed: body.seed, negative: body.negative, count: 1, signal: request.signal, onStatus });
        onStatus?.("Saving to your library");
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
            metaJson: JSON.stringify({ path: relative, mime: file.mime, model: model.displayName, ratio: body.ratio ?? "1:1", provider: model.provider }),
          },
        });
        made.push({ id: item.id, title: item.title, preview: item.preview, href: item.href, model: model.displayName, ratio: body.ratio ?? "1:1" });
      }
      return made;
    };
    if (body.stream) {
      return sseStream(async (send) => {
        try {
          const items = await produce((message) => send({ type: "status", message }));
          await recordUsage({ userId: user.id, provider: model.provider, modelId: model.modelId, useCase: "images", promptTokens: estimateTokens(body.prompt) * count, completionTokens: 1000 * count });
          for (const item of items) send({ type: "result", item });
          send({ type: "done", items, skills: routed.chips });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Image generation failed.";
          send({ type: "error", code: "image_failed", title: "The image did not come back", detail: message });
        }
      }, request.signal);
    }
    const items = await produce();
    await recordUsage({
      userId: user.id,
      provider: model.provider,
      modelId: model.modelId,
      useCase: "images",
      promptTokens: estimateTokens(body.prompt) * count,
      completionTokens: 1000 * count,
    });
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
