import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { completeChat } from "@/lib/providers/chat";
import { generateWorkbook } from "@/lib/sheets/generate";
import { rowsToXlsx, type SheetCell } from "@/lib/sheets/xlsx";
import { repairWorkbook } from "@/lib/sheets/validate";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { chooseModel, loadKeys } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";
import { auditSkills, skillsForRequest } from "@/lib/skills/apply";
import type { Workbook } from "@/lib/sheets/workbook";

const schema = z.object({
  rows: z.array(z.array(z.union([z.string(), z.number()]))).max(400).optional(),
  prompt: z.string().trim().max(4000).optional(),
  note: z.string().optional(),
});

export async function GET() {
  const user = await apiUser();
  if (!user) return unauthorized();
  const items = await prisma.libraryItem.findMany({ where: { userId: user.id, kind: "sheet" }, orderBy: { activityAt: "desc" }, take: 40 });
  return NextResponse.json({
    items: items.map((item) => ({ id: item.id, title: item.title, href: item.href, activityAt: item.activityAt })),
  });
}

export async function POST(request: Request) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const body = schema.parse(await request.json());
    const routed = skillsForRequest(request, "sheets", body.prompt || body.note || JSON.stringify(body.rows?.[0] ?? []));
    void auditSkills(user.id, "sheets", routed.skills.map((skill) => skill.id));
    if (body.rows && !body.prompt) {
      const bytes = await rowsToXlsx(body.rows as SheetCell[][]);
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": "attachment; filename=kibotai.xlsx",
          "x-kibotai-skills": JSON.stringify(routed.chips),
        },
      });
    }
    const prompt = body.prompt || body.note || "Price list";
    let book = generateWorkbook(prompt);
    const choice = await chooseModel(user, prompt, null);
    const keys = await loadKeys(user.id);
    const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
    if (choice.primary && key) {
      try {
        const result = await completeChat({
          provider: choice.primary.provider,
          modelId: choice.primary.modelId,
          key,
          messages: [
            { role: "system", content: "Return JSON only: {\"title\",\"sheets\":[{\"name\",\"rows\":[[headers],[values or =FORMULAS]]}],\"charts\":[{\"type\",\"title\",\"sheet\",\"categories\",\"values\"}]}. Totals must be =SUM(range) covering every data row. Line totals =B2*C2 on each row. No markdown." },
            { role: "user", content: prompt },
          ],
        });
        const parsed = jsonParse<{ title?: string; sheets?: { name: string; rows: (string | number)[][] }[]; charts?: Workbook["charts"] }>(result.text.replace(/```json|```/g, "").trim(), {});
        if (parsed.sheets?.[0]?.rows?.length) {
          const { fromRows } = await import("@/lib/sheets/workbook");
          book = repairWorkbook({
            title: parsed.title || book.title,
            sheets: parsed.sheets.map((sheet) => fromRows(sheet.name || "Sheet1", sheet.rows)),
            charts: parsed.charts || book.charts,
            active: 0,
          });
        }
      } catch {
        /* local workbook */
      }
    }
    const item = await prisma.libraryItem.create({
      data: {
        userId: user.id,
        kind: "sheet",
        title: book.title,
        href: "",
        metaJson: JSON.stringify({ workbook: book }),
      },
    });
    await prisma.libraryItem.update({ where: { id: item.id }, data: { href: `/sheets/${item.id}`, refId: item.id } });
    return NextResponse.json({ id: item.id, href: `/sheets/${item.id}`, workbook: book, skills: routed.chips, usedModel: Boolean(choice.primary && key) });
  } catch (error) {
    return fail(error);
  }
}

