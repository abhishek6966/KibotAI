import { a1, colName, evaluateCell, isError, parseA1, type BookData } from "@/lib/sheets/formula";
import type { Workbook } from "@/lib/sheets/workbook";

export function repairWorkbook(book: Workbook): Workbook {
  const next = structuredClone(book) as Workbook;
  for (const sheet of next.sheets) {
    const data = { sheets: next.sheets.map((item) => ({ name: item.name, cells: item.cells })) } satisfies BookData;
    for (const [ref, cell] of Object.entries(sheet.cells)) {
      if (!cell.f) continue;
      const parsed = parseA1(ref);
      if (!parsed) continue;
      const value = evaluateCell(data, sheet.name, ref);
      if (isError(value) && (value.error === "#REF!" || value.error === "#NAME?")) {
        const repaired = repairFormula(sheet.name, ref, cell.f, data);
        if (repaired) cell.f = repaired;
      }
    }
    fixTotals(sheet);
  }
  return next;
}

function repairFormula(sheet: string, ref: string, formula: string, book: BookData) {
  if (/#REF!|#NAME\?/i.test(formula)) return formula.replace(/#REF!|#NAME\?/gi, "0");
  const total = /sum/i.test(formula) ? formula : null;
  if (total) return total;
  const parsed = parseA1(ref);
  if (!parsed) return null;
  if (parsed.row > 1 && /total/i.test(String(book.sheets.find((item) => item.name === sheet)?.cells[a1(0, parsed.row)]?.v ?? ""))) {
    return `SUM(${colName(parsed.col)}2:${colName(parsed.col)}${parsed.row})`;
  }
  return null;
}

function fixTotals(sheet: Workbook["sheets"][number]) {
  for (let r = 1; r < sheet.rows; r += 1) {
    const label = String(sheet.cells[a1(0, r)]?.v ?? "").toLowerCase();
    if (label !== "total" && label !== "subtotal") continue;
    for (let c = 1; c < sheet.cols; c += 1) {
      const cell = sheet.cells[a1(c, r)];
      const above = [];
      for (let rr = 1; rr < r; rr += 1) {
        const prev = sheet.cells[a1(c, rr)];
        if (prev?.f || typeof prev?.v === "number") above.push(a1(c, rr));
      }
      if (!above.length) continue;
      const range = `${above[0]}:${above.at(-1)}`;
      const expected = `SUM(${range})`;
      if (!cell?.f || !/^SUM\(/i.test(cell.f) || !cell.f.toUpperCase().includes(above[0])) {
        sheet.cells[a1(c, r)] = { ...(cell || {}), f: expected, style: { ...(cell?.style || {}), bold: true } };
      }
    }
  }
}

export function formulaIssues(book: Workbook) {
  const data = { sheets: book.sheets.map((item) => ({ name: item.name, cells: item.cells })) };
  const issues: string[] = [];
  for (const sheet of book.sheets) {
    for (const ref of Object.keys(sheet.cells)) {
      const value = evaluateCell(data, sheet.name, ref);
      if (isError(value)) issues.push(`${sheet.name}!${ref} ${value.error}`);
    }
  }
  return issues;
}
