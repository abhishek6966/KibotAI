import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { editImageChain } from "@/lib/providers/image-edit-chain";
import { methodLabel, type ImageThreadMeta, type ImageThreadTurn } from "@/lib/images/thread";
import { parseVersion, type ImageVersion } from "@/lib/images/library-index";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, loadKeys, readMedia, saveMedia } from "@/lib/server/store";
import { jsonParse, uid } from "@/lib/utils";
import { sniffImage } from "@/lib/providers/image-check";

async function family(userId: string, id: string) {
  const item = await prisma.libraryItem.findFirst({ where: { userId, OR: [{ id }, { refId: id }] } });
  if (!item) return null;
  const href = item.href.startsWith("/images/") ? item.href : `/images/${item.refId || item.id}`;
  const items = await prisma.libraryItem.findMany({ where: { userId, kind: "image", href }, orderBy: { createdAt: "asc" } });
  return { root: item, href, items: items.length ? items : [item] };
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const group = await family(user.id, id);
  if (!group) return NextResponse.json({ error: "Image not found." }, { status: 404 });
  return NextResponse.json(serialize(group.root, group.items));
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const group = await family(user.id, id);
    if (!group) return NextResponse.json({ error: "Image not found." }, { status: 404 });
    const body = (await request.json()) as { prompt?: string; restoreId?: string; activeId?: string };
    if (body.restoreId || body.activeId) {
      const target = group.items.find((item) => item.id === body.restoreId || item.refId === body.restoreId || item.id === body.activeId || item.refId === body.activeId);
      if (!target) return NextResponse.json({ error: "Version not found." }, { status: 404 });
      const meta = jsonParse<ImageThreadMeta>(group.root.metaJson, {});
      await prisma.libraryItem.update({
        where: { id: group.root.id },
        data: { preview: target.preview, activityAt: new Date(), metaJson: JSON.stringify({ ...jsonParse(group.root.metaJson, {}), ...meta, activeVersionId: target.refId || target.id }) },
      });
      return NextResponse.json(serialize({ ...group.root, preview: target.preview }, group.items));
    }
    const instruction = String(body.prompt ?? "").trim();
    if (!instruction) return NextResponse.json({ error: "Describe the change." }, { status: 400 });
    const current = group.items.at(-1) ?? group.root;
    const currentMeta = jsonParse<{ path?: string; mime?: string; prompt?: string; seed?: number; ratio?: string }>(current.metaJson, {});
    const rootMeta = jsonParse<ImageThreadMeta & { path?: string; mime?: string }>(group.root.metaJson, {});
    if (!currentMeta.path) return NextResponse.json({ error: "This image has no file to edit." }, { status: 400 });
    const bytes = await readMedia(currentMeta.path);
    const keys = await loadKeys(user.id);
    const edited = await editImageChain({
      image: bytes,
      mime: currentMeta.mime || sniffImage(bytes) || "image/png",
      instruction,
      originalPrompt: currentMeta.prompt || rootMeta.prompt || group.root.title,
      seed: currentMeta.seed ?? rootMeta.seed,
      ratio: currentMeta.ratio || rootMeta.ratio,
      keys,
      signal: request.signal,
    });
    const mediaId = uid();
    const relative = await saveMedia(user.id, mediaId, extForMime(edited.mime), edited.bytes);
    const preview = `/api/media/${mediaId}?inline=1`;
    const child = await prisma.libraryItem.create({
      data: {
        userId: user.id,
        kind: "image",
        title: group.root.title,
        href: group.href,
        preview,
        refId: mediaId,
        metaJson: JSON.stringify({
          path: relative,
          mime: edited.mime,
          model: edited.modelId,
          provider: edited.provider,
          prompt: instruction,
          parentId: group.root.refId || group.root.id,
          method: edited.method,
          labeled: edited.labeled,
        }),
      },
    });
    const turns: ImageThreadTurn[] = [
      ...(rootMeta.thread ?? []),
      { id: uid(), role: "user", text: instruction, createdAt: new Date().toISOString() },
      {
        id: uid(),
        role: "assistant",
        text: methodLabel(edited.method, edited.labeled),
        versionId: child.refId || child.id,
        preview,
        method: edited.method,
        labeled: edited.labeled,
        createdAt: new Date().toISOString(),
      },
    ];
    await prisma.libraryItem.update({
      where: { id: group.root.id },
      data: {
        activityAt: new Date(),
        preview,
        metaJson: JSON.stringify({
          ...jsonParse(group.root.metaJson, {}),
          thread: turns,
          activeVersionId: child.refId || child.id,
        }),
      },
    });
    const next = await family(user.id, id);
    return NextResponse.json({
      ...serialize(next!.root, next!.items),
      method: edited.method,
      labeled: edited.labeled,
      label: methodLabel(edited.method, edited.labeled),
    });
  } catch (error) {
    return fail(error);
  }
}

function serialize(root: { id: string; title: string; href: string; preview: string | null; metaJson: string; createdAt: Date }, items: { id: string; title: string; preview: string | null; metaJson: string; createdAt: Date; refId: string | null }[]) {
  const meta = jsonParse<ImageThreadMeta>(root.metaJson, {});
  const versions: ImageVersion[] = items.map((item) => parseVersion(jsonParse(item.metaJson, {}), { id: item.refId || item.id, title: item.title, preview: item.preview, createdAt: item.createdAt.toISOString() }));
  return {
    id: root.id,
    title: root.title,
    href: root.href,
    preview: root.preview,
    prompt: meta.prompt || root.title,
    activeVersionId: meta.activeVersionId || versions.at(-1)?.id,
    versions,
    thread: meta.thread ?? [],
  };
}
