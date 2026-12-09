import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { extForMime, removeMedia, saveMedia } from "@/lib/server/store";
import { uid } from "@/lib/utils";

const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 1024 * 1024;

function mediaKind(mime: string, bytes: Buffer): "image" | "video" | null {
  if (mime === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image";
  if (mime === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image";
  if (mime === "image/gif" && ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "image";
  if (mime === "image/webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image";
  if (mime === "video/mp4" && bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp") return "video";
  if (mime === "video/webm" && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "video";
  return null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id: deckId } = await context.params;
  const deck = await prisma.deck.findFirst({ where: { id: deckId, userId: user.id }, select: { id: true } });
  if (!deck) return NextResponse.json({ error: "Deck not found." }, { status: 404 });

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Each photo or video must be 100 MB or smaller." }, { status: 413 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose a photo or video to upload." }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Each photo or video must be 100 MB or smaller." }, { status: 413 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = mediaKind(file.type, bytes);
    if (!kind) {
      return NextResponse.json({ error: "Use a PNG, JPEG, GIF, or WebP photo, or an MP4 or WebM video." }, { status: 415 });
    }

    const mediaId = uid();
    const name = file.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 120) || "media";
    const relative = await saveMedia(user.id, mediaId, extForMime(file.type), bytes);
    try {
      const item = await prisma.libraryItem.create({
        data: {
          id: mediaId,
          userId: user.id,
          kind: "slide_media",
          title: name.slice(0, 80),
          href: "/library",
          preview: `/api/media/${mediaId}?inline=1`,
          refId: mediaId,
          metaJson: JSON.stringify({ path: relative, mime: file.type, name }),
        },
        select: { id: true },
      });
      return NextResponse.json({ id: item.id, name, kind, url: `/api/media/${item.id}?inline=1` });
    } catch (error) {
      await removeMedia(relative);
      throw error;
    }
  } catch (error) {
    return fail(error);
  }
}
