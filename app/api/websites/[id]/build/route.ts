import { prisma } from "@/lib/db";
import { generateSite } from "@/lib/sites/generate";
import { applySitePatch, validateSite } from "@/lib/sites/validate";
import { apiUser, fail, sseStream, unauthorized } from "@/lib/server/http";
import { jsonParse } from "@/lib/utils";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const site = await prisma.website.findFirst({ where: { id, userId: user.id } });
    if (!site) return fail(new Error("Site not found."), 404);
    const body = (await request.json().catch(() => ({}))) as { answers?: Record<string, string>; note?: string };
    const answers = body.answers ?? jsonParse<Record<string, string>>(site.answersJson, {});
    const notes = body.note ? [body.note] : [];
    return sseStream(async (send) => {
      send({ type: "status", message: "Reading the brief" });
      let built = generateSite({
        brief: site.brief,
        answers,
        notes,
        seoTitle: site.seoTitle,
        seoDescription: site.seoDescription,
        hideBadge: site.hideBadge,
      });
      if (body.note) built = { ...built, files: applySitePatch(built.files, body.note) };
      const check = validateSite(built.files);
      built.warnings.push(...check.warnings);
      const versions = jsonParse<{ id: string; label: string; createdAt: string; files: Record<string, string> }[]>(site.versionsJson, []);
      const previous = jsonParse<Record<string, string>>(site.filesJson, {});
      if (Object.keys(previous).length) {
        versions.unshift({ id: crypto.randomUUID(), label: "Previous build", createdAt: new Date().toISOString(), files: previous });
      }
      const steps = built.log.map((label, index) => ({ label, state: index === built.log.length - 1 ? "active" : "done" }));
      send({ type: "steps", steps });
      await prisma.website.update({
        where: { id },
        data: {
          answersJson: JSON.stringify(answers),
          filesJson: JSON.stringify(built.files),
          versionsJson: JSON.stringify(versions.slice(0, 20)),
          warningsJson: JSON.stringify(built.warnings),
          status: "ready",
          awake: true,
          activityAt: new Date(),
          logJson: JSON.stringify([
            { type: "user", text: body.note ? body.note : site.brief },
            { type: "thought", text: "Laid out the pages from the brief and the answers, then wrote the files." },
            { type: "steps", items: built.log.map((label) => ({ label, state: "done" })) },
            { type: "files", paths: Object.keys(built.files) },
          ]),
        },
      });
      const root = process.env.KIBOTAI_DATA_DIR;
      if (root) {
        const dir = path.join(root, "websites", site.slug);
        await mkdir(dir, { recursive: true });
        for (const [file, content] of Object.entries(built.files)) {
          await writeFile(path.join(dir, file), content);
        }
      }
      send({ type: "files", paths: Object.keys(built.files) });
      send({ type: "ready", id });
    }, request.signal);
  } catch (error) {
    return fail(error);
  }
}
