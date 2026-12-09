import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { prisma } from "@/lib/db";
import { apiUser, unauthorized } from "@/lib/server/http";
import { mediaFilePath, readMedia } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";
import { stripCornerWatermark } from "@/lib/image/strip";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const item = await prisma.libraryItem.findFirst({ where: { userId: user.id, OR: [{ id }, { refId: id }] } });
  if (!item) return new Response("Not found", { status: 404 });
  const meta = jsonParse<{ path?: string; mime?: string; name?: string }>(item.metaJson, {});
  if (!meta.path) {
    if (item.preview?.startsWith("/seed/")) return Response.redirect(new URL(item.preview, "http://localhost"));
    return new Response("No file", { status: 404 });
  }
  if (meta.path.startsWith("db:") || meta.path.startsWith("s3:")) {
    const stored = await readMedia(meta.path);
    const bytes = (meta.mime || "").startsWith("image/") ? await stripCornerWatermark(stored) : stored;
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": meta.mime || "application/octet-stream", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
    });
  }
  const filePath = mediaFilePath(meta.path);
  const file = await stat(filePath);
  const inline = new URL(request.url).searchParams.get("inline") === "1";
  const imageExtensions: Record<string, string> = {
    "image/avif": "avif",
    "image/gif": "gif",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/svg+xml": "svg",
    "image/webp": "webp",
  };
  const fallbackName = item.title || "image";
  const extension = imageExtensions[meta.mime ?? ""];
  const defaultName = extension && !fallbackName.toLowerCase().endsWith(`.${extension}`)
    ? `${fallbackName}.${extension}`
    : fallbackName;
  const storedName = meta.name?.trim();
  const sourceName = storedName && !["image", "media"].includes(storedName.toLowerCase()) ? storedName : defaultName;
  const name = sourceName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 120);
  const headers: Record<string, string> = {
    "Content-Type": meta.mime || "application/octet-stream",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": inline ? "inline" : `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  };
  if (meta.mime?.startsWith("video/")) headers["Accept-Ranges"] = "bytes";

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
    }
    const start = match[1] ? Number(match[1]) : Math.max(0, file.size - Number(match[2]));
    const end = match[2] && match[1] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= file.size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
    }
    headers["Content-Range"] = `bytes ${start}-${end}/${file.size}`;
    headers["Content-Length"] = String(end - start + 1);
    const stream = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream<Uint8Array>;
    return new Response(stream, { status: 206, headers });
  }

  headers["Content-Length"] = String(file.size);
  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>;
  return new Response(stream, { headers });
}
