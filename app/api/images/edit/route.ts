import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { GEMINI_IMAGE_MODELS, editImage } from "@/lib/providers/images";
import { ProviderError } from "@/lib/providers/types";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, modelByRef, saveMedia } from "@/lib/server/store";
import { uid } from "@/lib/utils";
import { mockRequested, tinyPng } from "@/lib/server/mock-media";

const AI_PROMPTS: Record<string, string> = {
  enhance: "Photoreal enhancement: sharper detail, natural color, keep the same composition, no watermark.",
  relight: "Relight this photograph with cinematic lighting. Keep the same subject and framing.",
  "change sky": "Replace the sky with a dramatic natural sky. Keep the rest of the scene.",
  "swap background": "Replace the background with a clean, photoreal setting. Keep the subject.",
  expand: "Outpaint and expand the canvas naturally on every side. Keep the subject.",
  "face restore": "Restore faces: natural skin, sharp eyes, keep identity. No beauty filter look.",
  colorize: "Colorize this image with realistic colors. Keep structure.",
  "edit text": "Redraw any lettering so it is sharp and spelled correctly. Keep layout.",
  "style transfer": "Restyle this image as a cohesive photoreal photograph. Keep composition.",
  variations: "Create a close variation of this image. Same subject, slightly different framing.",
  "remove object": "Remove the masked or distracting object and fill the area naturally.",
};

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const form = await request.formData();
    const prompt = String(form.get("prompt") ?? "").trim();
    const mode = String(form.get("mode") ?? "edit");
    const modelRef = String(form.get("modelRef") ?? "auto");
    const image = form.get("image");
    const mask = form.get("mask");
    if (!(image instanceof File)) return NextResponse.json({ error: "Add an image and a prompt." }, { status: 400 });
    if (mockRequested(request)) {
      const id = uid();
      const relative = await saveMedia(user.id, id, "png", tinyPng());
      const item = await prisma.libraryItem.create({
        data: { userId: user.id, kind: "image", title: (prompt || mode).slice(0, 80), href: `/images/${id}`, preview: `/api/media/${id}`, refId: id, metaJson: JSON.stringify({ path: relative, mime: "image/png", model: "mock", edit: mode }) },
      });
      return NextResponse.json({ id: item.id, preview: item.preview, model: "mock" });
    }
    const instruction = AI_PROMPTS[mode] ? `${AI_PROMPTS[mode]} ${prompt}`.trim() : prompt;
    if (!instruction) return NextResponse.json({ error: "Add an image and a prompt." }, { status: 400 });
    const keys = await loadKeys(user.id);
    const selected = modelRef !== "auto" ? await modelByRef(user.id, modelRef) : null;
    const attempts: { provider: "google" | "openai" | "openrouter"; modelId: string; key: string }[] = [];
    if (selected && (selected.provider === "google" || selected.provider === "openai" || selected.provider === "openrouter") && keys.get(selected.provider)) {
      attempts.push({ provider: selected.provider, modelId: selected.modelId, key: keys.get(selected.provider)! });
    }
    if (keys.has("google")) {
      for (const modelId of GEMINI_IMAGE_MODELS) attempts.push({ provider: "google", modelId, key: keys.get("google")! });
    }
    if (keys.has("openai")) attempts.push({ provider: "openai", modelId: "gpt-image-1", key: keys.get("openai")! });
    if (keys.has("openrouter")) attempts.push({ provider: "openrouter", modelId: "openai/gpt-image-1", key: keys.get("openrouter")! });
    if (!attempts.length) {
      return NextResponse.json({
        error: "This AI edit needs a Gemini or OpenAI image key. Add one in Settings > API keys.",
        code: "no_image_model",
      }, { status: 400 });
    }
    const imageBytes = Buffer.from(await image.arrayBuffer());
    const maskBytes = mask instanceof File ? Buffer.from(await mask.arrayBuffer()) : undefined;
    const failures: string[] = [];
    for (const attempt of attempts) {
      try {
        const file = await editImage({
          provider: attempt.provider,
          modelId: attempt.modelId,
          key: attempt.key,
          prompt: instruction,
          image: imageBytes,
          mime: image.type || "image/png",
          mask: maskBytes,
        });
        const id = uid();
        const relative = await saveMedia(user.id, id, extForMime(file.mime), file.bytes);
        const item = await prisma.libraryItem.create({
          data: {
            userId: user.id,
            kind: "image",
            title: instruction.slice(0, 80),
            href: `/images/${id}`,
            preview: `/api/media/${id}`,
            refId: id,
            metaJson: JSON.stringify({ path: relative, mime: file.mime, model: attempt.modelId, edit: mode, provider: attempt.provider }),
          },
        });
        return NextResponse.json({ id: item.id, preview: item.preview, model: attempt.modelId, provider: attempt.provider });
      } catch (error) {
        failures.push(error instanceof ProviderError ? error.message : error instanceof Error ? error.message : "edit failed");
      }
    }
    return NextResponse.json({ error: failures.join(" ") || "Image edit failed.", code: "image_failed" }, { status: 502 });
  } catch (error) {
    return fail(error);
  }
}
