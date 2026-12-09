import { rowsToXlsx, sheetsToXlsx, type SheetCell as XCell } from "@/lib/sheets/xlsx";
import { a1, colIndex } from "@/lib/sheets/formula";
import { emptySheet, fromRows, type Workbook } from "@/lib/sheets/workbook";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function workbookToXlsx(book: Workbook) {
  return sheetsToXlsx(book.sheets.map((sheet) => ({
    name: sheet.name,
    rows: Array.from({ length: sheet.rows }, (_, r) =>
      Array.from({ length: sheet.cols }, (_, c) => {
        const cell = sheet.cells[a1(c, r)];
        if (!cell) return "";
        if (cell.f) return `=${cell.f}`;
        return cell.v ?? "";
      }) as XCell[],
    ),
  })));
}

export function workbookToCsv(book: Workbook) {
  const sheet = book.sheets[book.active] ?? book.sheets[0];
  const lines = [];
  for (let r = 0; r < sheet.rows; r += 1) {
    const row = [];
    for (let c = 0; c < sheet.cols; c += 1) {
      const cell = sheet.cells[a1(c, r)];
      const value = cell?.f ? `=${cell.f}` : String(cell?.v ?? "");
      row.push(/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    }
    if (row.some((item) => item)) lines.push(row.join(","));
  }
  return lines.join("\n");
}

export function csvToWorkbook(title: string, csv: string): Workbook {
  const rows = csv.split(/\r?\n/).filter(Boolean).map((line) => splitCsv(line));
  return { title, sheets: [fromRows("Sheet1", rows)], charts: [], active: 0 };
}

function splitCsv(line: string) {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (q) {
      if (char === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (char === '"') q = false;
      else cur += char;
    } else if (char === '"') q = true;
    else if (char === ",") {
      out.push(cur);
      cur = "";
    } else cur += char;
  }
  out.push(cur);
  return out;
}

export async function xlsxToWorkbook(title: string, bytes: Buffer): Promise<Workbook> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(bytes);
  const shared = zip.file("xl/sharedStrings.xml") ? await zip.file("xl/sharedStrings.xml")!.async("string") : "";
  const strings = [...shared.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => match[1]);
  const workbookXml = zip.file("xl/workbook.xml") ? await zip.file("xl/workbook.xml")!.async("string") : "";
  const names = [...workbookXml.matchAll(/<sheet[^>]*name="([^"]+)"/g)].map((match) => match[1]);
  const sheets = [];
  for (let i = 0; i < Math.max(1, names.length); i += 1) {
    const xml = zip.file(`xl/worksheets/sheet${i + 1}.xml`) ? await zip.file(`xl/worksheets/sheet${i + 1}.xml`)!.async("string") : "";
    const sheet = emptySheet(names[i] || `Sheet${i + 1}`, 30, 12);
    for (const cell of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*)>([\s\S]*?)<\/c>/g)) {
      const ref = `${cell[1]}${cell[2]}`;
      const formula = cell[4].match(/<f[^>]*>([\s\S]*?)<\/f>/)?.[1];
      const value = cell[4].match(/<v>([\s\S]*?)<\/v>/)?.[1];
      const inline = cell[4].match(/<t>([\s\S]*?)<\/t>/)?.[1];
      if (formula) sheet.cells[ref] = { f: formula };
      else if (cell[3].includes('t="s"') && value) sheet.cells[ref] = { v: strings[Number(value)] ?? value };
      else if (inline) sheet.cells[ref] = { v: inline };
      else if (value && !Number.isNaN(Number(value))) sheet.cells[ref] = { v: Number(value) };
      else if (value) sheet.cells[ref] = { v: value };
      sheet.rows = Math.max(sheet.rows, Number(cell[2]) + 4);
      sheet.cols = Math.max(sheet.cols, colIndex(cell[1]) + 3);
    }
    sheets.push(sheet);
  }
  return { title, sheets: sheets.length ? sheets : [emptySheet("Sheet1")], charts: [], active: 0 };
}

export async function workbookToPdf(book: Workbook) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([720, 540]);
  page.drawText(book.title, { x: 36, y: 500, size: 16, font, color: rgb(0.07, 0.09, 0.15) });
  const sheet = book.sheets[book.active];
  let y = 470;
  for (let r = 0; r < Math.min(sheet.rows, 20); r += 1) {
    let x = 36;
    for (let c = 0; c < Math.min(sheet.cols, 6); c += 1) {
      const cell = sheet.cells[a1(c, r)];
      const text = cell?.f ? `=${cell.f}` : String(cell?.v ?? "");
      page.drawText(text.slice(0, 18), { x, y, size: 9, font });
      x += 110;
    }
    y -= 16;
  }
  return Buffer.from(await pdf.save());
}

export { rowsToXlsx };
