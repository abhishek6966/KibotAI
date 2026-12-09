import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { mediaBackend } from "@/lib/runtime/hosted";
import { signAws } from "@/lib/providers/sigv4";

const diskRoot = () => path.join(process.cwd(), "data", "media");

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function saveDisk(userId: string, id: string, ext: string, bytes: Buffer) {
  const dir = path.join(diskRoot(), userId);
  await mkdir(dir, { recursive: true });
  const relative = path.join(userId, `${id}${ext}`).replaceAll("\\", "/");
  await writeFile(path.join(diskRoot(), relative), bytes);
  return relative;
}

async function readDisk(relative: string) {
  const root = path.resolve(diskRoot());
  const full = path.resolve(root, relative);
  if (!full.startsWith(root)) throw new Error("Invalid media path.");
  return readFile(full);
}

function asBytes(bytes: Buffer) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

async function saveDb(userId: string, id: string, mime: string, bytes: Buffer) {
  const payload = asBytes(bytes);
  await prisma.mediaObject.upsert({
    where: { id },
    update: { userId, mime, bytes: payload },
    create: { id, userId, mime, bytes: payload },
  });
  return `db:${id}`;
}

async function readDb(relative: string) {
  const row = await prisma.mediaObject.findUnique({ where: { id: relative.slice(3) } });
  if (!row) throw new Error("Missing media.");
  return Buffer.from(row.bytes);
}

function s3Config() {
  const endpoint = (process.env.S3_ENDPOINT || "").replace(/\/$/, "");
  const bucket = process.env.S3_BUCKET || "";
  const accessKeyId = process.env.S3_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || "";
  const region = process.env.S3_REGION || "auto";
  return { endpoint, bucket, accessKeyId, secretAccessKey, region };
}

async function s3Request(method: string, key: string, body?: Buffer, contentType?: string) {
  const config = s3Config();
  const url = `${config.endpoint}/${config.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const signed = signAws({
    method,
    url,
    region: config.region,
    service: "s3",
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    payloadHash: body ? sha256(body) : sha256(Buffer.alloc(0)),
  });
  const response = await fetch(url, {
    method,
    headers: { ...signed, ...(contentType ? { "content-type": contentType } : {}) },
    body: body ? new Uint8Array(body) : undefined,
  });
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).slice(0, 180);
    throw new Error(`Object storage returned ${response.status}. ${text}`.trim());
  }
  return response;
}

async function saveS3(userId: string, id: string, ext: string, mime: string, bytes: Buffer) {
  const key = `media/${userId}/${id}${ext}`;
  await s3Request("PUT", key, bytes, mime);
  return `s3:${key}`;
}

async function readS3(relative: string) {
  const response = await s3Request("GET", relative.slice(3));
  return Buffer.from(await response.arrayBuffer());
}

export async function saveMedia(userId: string, id: string, ext: string, bytes: Buffer, mime = "application/octet-stream") {
  const backend = mediaBackend();
  if (backend === "s3") return saveS3(userId, id, ext, mime, bytes);
  if (backend === "db") return saveDb(userId, id, mime, bytes);
  return saveDisk(userId, id, ext, bytes);
}

export async function readMedia(relative: string) {
  if (relative.startsWith("db:")) return readDb(relative);
  if (relative.startsWith("s3:")) return readS3(relative);
  return readDisk(relative);
}
