import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { completeChat } from "@/lib/providers/chat";
import { applySheetEdit } from "@/lib/sheets/generate";
import { workbookToCsv, workbookToPdf, workbookToXlsx, csvToWorkbook, xlsxToWorkbook } from "@/lib/sheets/io";
import { repairWorkbook } from "@/lib/sheets/validate";
import { fromRows, type Workbook } from "@/lib/sheets/workbook";
import { apiUser, fail, unauthorized } from "@/lib/server/http";
import { chooseModel, loadKeys } from "@/lib/server/store";
import { jsonParse } from "@/lib/utils";

async function owned(userId: string, id: string) {
  return prisma.libraryItem.findFirst({ where: { userId, id, kind: "sheet" } });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const item = await owned(user.id, id);
  if (!item) return NextResponse.json({ error: "Sheet not found." }, { status: 404 });
  const meta = jsonParse<{ workbook?: Workbook }>(item.metaJson, {});
  return NextResponse.json({ id: item.id, title: item.title, workbook: meta.workbook });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const item = await owned(user.id, id);
    if (!item) return NextResponse.json({ error: "Sheet not found." }, { status: 404 });
    const body = (await request.json()) as { workbook?: Workbook; note?: string };
    const meta = jsonParse<{ workbook?: Workbook }>(item.metaJson, {});
    let workbook = body.workbook || meta.workbook;
    if (!workbook) return NextResponse.json({ error: "No workbook." }, { status: 400 });
    if (body.note) {
      workbook = applySheetEdit(workbook, body.note);
      const choice = await chooseModel(user, body.note, null);
      const keys = await loadKeys(user.id);
      const key = choice.primary ? keys.get(choice.primary.provider) : undefined;
      if (choice.primary && key) {
        try {
          const result = await completeChat({
            provider: choice.primary.provider,
            modelId: choice.primary.modelId,
            key,
            messages: [
              { role: "system", content: "Return JSON only: {\"title\",\"sheets\":[{\"name\",\"rows\":[[headers],[values or =FORMULAS]]}],\"charts\":[{\"type\",\"title\",\"sheet\",\"categories\",\"values\"}]}. Apply the user edit to the current workbook. Totals must be =SUM covering every data row. Line totals like =B2*C2. No markdown." },
              { role: "user", content: `Edit: ${body.note}\nCurrent workbook JSON:\n${JSON.stringify({ title: workbook.title, sheets: workbook.sheets.map((sheet) => ({ name: sheet.name, rows: Object.entries(sheet.cells).slice(0, 80) })), charts: workbook.charts })}` },
            ],
          });
          const parsed = jsonParse<{ title?: string; sheets?: { name: string; rows: (string | number)[][] }[]; charts?: Workbook["charts"] }>(result.text.replace(/```json|```/g, "").trim(), {});
          if (parsed.sheets?.[0]?.rows?.length) {
            workbook = repairWorkbook({
              title: parsed.title || workbook.title,
              sheets: parsed.sheets.map((sheet) => fromRows(sheet.name || "Sheet1", sheet.rows)),
              charts: parsed.charts || workbook.charts,
              active: workbook.active,
            });
          }
        } catch {
          /* keep heuristic edit */
        }
      }
    }
    workbook = repairWorkbook(workbook);
    await prisma.libraryItem.update({
      where: { id },
      data: { title: workbook.title, activityAt: new Date(), metaJson: JSON.stringify({ workbook }) },
    });
    return NextResponse.json({ id, workbook });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  const item = await owned(user.id, id);
  if (!item) return NextResponse.json({ error: "Sheet not found." }, { status: 404 });
  const meta = jsonParse<{ workbook?: Workbook }>(item.metaJson, {});
  if (!meta.workbook) return NextResponse.json({ error: "No workbook." }, { status: 400 });
  const url = new URL(request.url);
  const format = url.searchParams.get("format") || "xlsx";
  if (format === "csv") {
    return new Response(workbookToCsv(meta.workbook), { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${item.title}.csv"` } });
  }
  if (format === "pdf") {
    const bytes = await workbookToPdf(meta.workbook);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${item.title}.pdf"` } });
  }
  const bytes = await workbookToXlsx(meta.workbook);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${item.title}.xlsx"`,
    },
  });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (!user) return unauthorized();
  try {
    const { id } = await context.params;
    const item = await owned(user.id, id);
    if (!item) return NextResponse.json({ error: "Sheet not found." }, { status: 404 });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Attach a csv or xlsx file." }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const workbook = file.name.endsWith(".csv")
      ? csvToWorkbook(file.name, bytes.toString("utf8"))
      : await xlsxToWorkbook(file.name.replace(/\.(xlsx|csv)$/i, ""), bytes);
    await prisma.libraryItem.update({ where: { id }, data: { title: workbook.title, metaJson: JSON.stringify({ workbook }), activityAt: new Date() } });
    return NextResponse.json({ id, workbook });
  } catch (error) {
    return fail(error);
  }
}
