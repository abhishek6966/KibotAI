import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { bestModel } from "@/lib/providers/assign";
import { editImage } from "@/lib/providers/images";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, loadModels, modelByRef, saveMedia } from "@/lib/server/store";
import { uid } from "@/lib/utils";
import { mockRequested, tinyPng } from "@/lib/server/mock-media";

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
    if (!prompt) return NextResponse.json({ error: "Add an image and a prompt." }, { status: 400 });
    const models = await loadModels(user.id);
    const model = modelRef !== "auto" ? await modelByRef(user.id, modelRef) : bestModel(models, "images");
    if (!model) return NextResponse.json({ error: "Add a key that supports image editing.", code: "no_image_model" }, { status: 400 });
    const keys = await loadKeys(user.id);
    const key = keys.get(model.provider);
    if (!key) return NextResponse.json({ error: "The image model’s key is missing.", code: "no_image_model" }, { status: 400 });
    const instruction =
      mode === "remove" ? `Remove the masked object and fill the area naturally. ${prompt}` : mode === "background" ? `Replace the background. ${prompt}` : mode === "upscale" ? `Increase clarity and detail without changing the subject. ${prompt}` : prompt;
    const file = await editImage({
      provider: model.provider,
      modelId: model.modelId,
      key,
      prompt: instruction,
      image: Buffer.from(await image.arrayBuffer()),
      mime: image.type || "image/png",
      mask: mask instanceof File ? Buffer.from(await mask.arrayBuffer()) : undefined,
    });
    const id = uid();
    const relative = await saveMedia(user.id, id, extForMime(file.mime), file.bytes);
    const item = await prisma.libraryItem.create({
      data: {
        userId: user.id,
        kind: "image",
        title: prompt.slice(0, 80),
        href: `/images/${id}`,
        preview: `/api/media/${id}`,
        refId: id,
        metaJson: JSON.stringify({ path: relative, mime: file.mime, model: model.displayName, edit: mode }),
      },
    });
    return NextResponse.json({ id: item.id, preview: item.preview, model: model.displayName });
  } catch (error) {
    return fail(error);
  }
}
