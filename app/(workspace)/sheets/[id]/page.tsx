import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { jsonParse } from "@/lib/utils";
import { SheetEditor } from "@/components/studios/sheet-editor";
import { generateWorkbook } from "@/lib/sheets/generate";
import type { Workbook } from "@/lib/sheets/workbook";

export default async function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const item = await prisma.libraryItem.findFirst({ where: { id, userId: user.id, kind: "sheet" } });
  if (!item) notFound();
  const meta = jsonParse<{ workbook?: Workbook }>(item.metaJson, {});
  const workbook = meta.workbook || generateWorkbook(item.title);
  return <SheetEditor id={item.id} initial={workbook} />;
}
