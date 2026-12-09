import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { exportFilter } from "@/lib/video/mix";
import { apiUser, fail, unauthorized } from "@/lib/server/http";

const schema = z.object({
  caption: z.string().max(80).optional(),
  seconds: z.coerce.number().min(1).max(12).optional(),
  width: z.coerce.number().optional(),
  height: z.coerce.number().optional(),
  volume: z.coerce.number().min(0).max(1).optional(),
  fadeIn: z.coerce.number().min(0).max(6).optional(),
  fadeOut: z.coerce.number().min(0).max(6).optional(),
});

const FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const dir = await mkdtemp(path.join(tmpdir(), "kibotai-video-"));
  try {
    const { fields, musicPath } = await readBody(request, dir);
    const body = schema.parse(fields);
    const seconds = body.seconds ?? 4;
    const width = body.width ?? 1280;
    const height = body.height ?? 720;
    const graph = exportFilter({
      caption: body.caption || "KibotAI",
      seconds,
      font: FONT,
      hasMusic: Boolean(musicPath),
      volume: body.volume ?? 0.7,
      fadeIn: body.fadeIn ?? 0,
      fadeOut: body.fadeOut ?? 0,
    });
    const out = path.join(dir, "out.mp4");
    const args = [
      "-y",
      "-f", "lavfi", "-i", `color=c=0x1F2937:s=${width}x${height}:d=${seconds}`,
      "-f", "lavfi", "-i", `sine=frequency=220:duration=${seconds}`,
    ];
    if (musicPath) args.push("-i", musicPath);
    args.push("-filter_complex", graph.filter, "-map", graph.mapVideo, "-map", graph.mapAudio, "-shortest", "-pix_fmt", "yuv420p", out);
    await run("ffmpeg", args);
    const bytes = await readFile(out);
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "video/mp4", "Content-Disposition": "attachment; filename=kibotai-edit.mp4" },
    });
  } catch (error) {
    return fail(error);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function readBody(request: Request, dir: string) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("multipart/form-data")) {
    return { fields: await request.json(), musicPath: "" };
  }
  const form = await request.formData();
  const read = (key: string) => {
    const value = form.get(key);
    return value == null || value === "" ? undefined : value;
  };
  const fields = {
    caption: String(form.get("caption") ?? ""),
    seconds: read("seconds"),
    width: read("width"),
    height: read("height"),
    volume: read("volume"),
    fadeIn: read("fadeIn"),
    fadeOut: read("fadeOut"),
  };
  const music = form.get("music");
  if (!(music instanceof File) || music.size === 0) return { fields, musicPath: "" };
  if (music.size > 15_000_000) throw new Error("Music files need to stay under 15 MB.");
  const musicPath = path.join(dir, "music");
  await writeFile(musicPath, Buffer.from(await music.arrayBuffer()));
  return { fields, musicPath };
}

function run(cmd: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg could not mix the clip"))));
  });
}
