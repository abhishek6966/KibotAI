import { a1, colName, evaluateBook, isError, type BookData, type CellData, type CellValue } from "@/lib/sheets/formula";

export type CellStyle = {
  bold?: boolean;
  color?: string;
  fill?: string;
  align?: "left" | "center" | "right";
  border?: boolean;
  format?: "general" | "number" | "currency" | "percent" | "date";
};

export type SheetCell = CellData & { style?: CellStyle };
export type Merge = { r1: number; c1: number; r2: number; c2: number };
export type Validation = { range: string; options: string[] };
export type Condition = { range: string; op: ">" | "<" | "="; value: number; fill: string };
export type ChartSpec = { type: "bar" | "line" | "pie" | "area"; title: string; sheet: string; categories: string; values: string };
export type Sheet = {
  name: string;
  rows: number;
  cols: number;
  cells: Record<string, SheetCell>;
  colWidths?: number[];
  frozenRows?: number;
  frozenCols?: number;
  merges?: Merge[];
  validations?: Validation[];
  conditions?: Condition[];
  filterRow?: number;
};
export type Workbook = { title: string; sheets: Sheet[]; charts: ChartSpec[]; active: number };

export function emptySheet(name: string, rows = 40, cols = 12): Sheet {
  return { name, rows, cols, cells: {}, colWidths: Array.from({ length: cols }, () => 112), frozenRows: 1 };
}

export function emptyWorkbook(title = "Workbook"): Workbook {
  return { title, sheets: [emptySheet("Sheet1")], charts: [], active: 0 };
}

export function setCell(sheet: Sheet, row: number, col: number, raw: string): Sheet {
  const ref = a1(col, row);
  const cells = { ...sheet.cells };
  const prev = cells[ref] || {};
  const trim = raw.trim();
  if (!trim) {
    delete cells[ref];
    return { ...sheet, cells };
  }
  if (trim.startsWith("=")) cells[ref] = { ...prev, f: trim.slice(1), v: undefined };
  else if (trim !== "" && !Number.isNaN(Number(trim))) cells[ref] = { ...prev, v: Number(trim), f: undefined };
  else cells[ref] = { ...prev, v: raw, f: undefined };
  return { ...sheet, cells, rows: Math.max(sheet.rows, row + 2), cols: Math.max(sheet.cols, col + 2) };
}

export function toBookData(book: Workbook): BookData {
  return { sheets: book.sheets.map((sheet) => ({ name: sheet.name, cells: sheet.cells })) };
}

export function computed(book: Workbook) {
  return evaluateBook(toBookData(book));
}

export function cellInput(cell?: SheetCell) {
  if (!cell) return "";
  if (cell.f) return `=${cell.f}`;
  return cell.v == null ? "" : String(cell.v);
}

export function rowsOf(sheet: Sheet): (string | number)[][] {
  const rows: (string | number)[][] = [];
  for (let r = 0; r < sheet.rows; r += 1) {
    const line: (string | number)[] = [];
    for (let c = 0; c < sheet.cols; c += 1) {
      const cell = sheet.cells[a1(c, r)];
      const value = cell?.f ? `=${cell.f}` : (cell?.v ?? "");
      line.push(typeof value === "boolean" ? (value ? "TRUE" : "FALSE") : value);
    }
    rows.push(line);
  }
  return rows;
}

export function fromRows(name: string, rows: (string | number)[][]): Sheet {
  const sheet = emptySheet(name, Math.max(20, rows.length + 4), Math.max(8, ...rows.map((row) => row.length)));
  rows.forEach((row, r) => row.forEach((value, c) => {
    const next = setCell(sheet, r, c, String(value ?? ""));
    Object.assign(sheet.cells, next.cells);
  }));
  return sheet;
}

export function applySort(sheet: Sheet, col: number, header = true) {
  const start = header ? 1 : 0;
  const records = [];
  for (let r = start; r < sheet.rows; r += 1) {
    const row: Record<string, SheetCell> = {};
    let empty = true;
    for (let c = 0; c < sheet.cols; c += 1) {
      const cell = sheet.cells[a1(c, r)];
      if (cell) {
        empty = false;
        row[colName(c)] = cell;
      }
    }
    if (!empty) records.push(row);
  }
  records.sort((a, b) => String(a[colName(col)]?.v ?? a[colName(col)]?.f ?? "").localeCompare(String(b[colName(col)]?.v ?? b[colName(col)]?.f ?? ""), undefined, { numeric: true }));
  const cells = { ...sheet.cells };
  for (let r = start; r < sheet.rows; r += 1) {
    for (let c = 0; c < sheet.cols; c += 1) delete cells[a1(c, r)];
  }
  records.forEach((row, i) => {
    Object.entries(row).forEach(([name, cell]) => {
      cells[`${name}${start + i + 1}`] = cell;
    });
  });
  return { ...sheet, cells };
}

export function chartSeries(book: Workbook, chart: ChartSpec) {
  const values = computed(book);
  const sheet = book.sheets.find((item) => item.name === chart.sheet) ?? book.sheets[book.active];
  const cats = expandRange(chart.categories).map((ref) => String(values[sheet.name]?.[ref] ?? sheet.cells[ref]?.v ?? ref));
  const nums = expandRange(chart.values).map((ref) => {
    const value = values[sheet.name]?.[ref];
    return typeof value === "number" && !isError(value) ? value : Number(sheet.cells[ref]?.v) || 0;
  });
  return { labels: cats, values: nums };
}

export function expandRange(spec: string) {
  const [start, end] = spec.split(":");
  const a = start.match(/([A-Za-z]+)(\d+)/);
  const b = (end || start).match(/([A-Za-z]+)(\d+)/);
  if (!a || !b) return [spec];
  const refs: string[] = [];
  const c0 = start.charCodeAt(0);
  const c1 = (end || start).charCodeAt(0);
  const r0 = Number(a[2]);
  const r1 = Number(b[2]);
  for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r += 1) {
    for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c += 1) refs.push(`${String.fromCharCode(c)}${r}`);
  }
  return refs;
}

export function insertRow(sheet: Sheet, at: number): Sheet {
  const cells: Record<string, SheetCell> = {};
  for (const [ref, cell] of Object.entries(sheet.cells)) {
    const parsed = ref.match(/^([A-Z]+)(\d+)$/i);
    if (!parsed) continue;
    const row = Number(parsed[2]) - 1;
    const next = row >= at ? `${parsed[1]}${row + 2}` : ref;
    cells[next] = cell;
  }
  return { ...sheet, cells, rows: sheet.rows + 1 };
}

export function deleteRow(sheet: Sheet, at: number): Sheet {
  const cells: Record<string, SheetCell> = {};
  for (const [ref, cell] of Object.entries(sheet.cells)) {
    const parsed = ref.match(/^([A-Z]+)(\d+)$/i);
    if (!parsed) continue;
    const row = Number(parsed[2]) - 1;
    if (row === at) continue;
    const next = row > at ? `${parsed[1]}${row}` : ref;
    cells[next] = cell;
  }
  return { ...sheet, cells, rows: Math.max(4, sheet.rows - 1) };
}

export function insertCol(sheet: Sheet, at: number): Sheet {
  const cells: Record<string, SheetCell> = {};
  for (const [ref, cell] of Object.entries(sheet.cells)) {
    const parsed = ref.match(/^([A-Z]+)(\d+)$/i);
    if (!parsed) continue;
    const col = colIndexName(parsed[1]);
    const next = col >= at ? `${colName(col + 1)}${parsed[2]}` : ref;
    cells[next] = cell;
  }
  const widths = [...(sheet.colWidths || [])];
  widths.splice(at, 0, 112);
  return { ...sheet, cells, cols: sheet.cols + 1, colWidths: widths };
}

export function deleteCol(sheet: Sheet, at: number): Sheet {
  const cells: Record<string, SheetCell> = {};
  for (const [ref, cell] of Object.entries(sheet.cells)) {
    const parsed = ref.match(/^([A-Z]+)(\d+)$/i);
    if (!parsed) continue;
    const col = colIndexName(parsed[1]);
    if (col === at) continue;
    const next = col > at ? `${colName(col - 1)}${parsed[2]}` : ref;
    cells[next] = cell;
  }
  const widths = [...(sheet.colWidths || [])];
  widths.splice(at, 1);
  return { ...sheet, cells, cols: Math.max(3, sheet.cols - 1), colWidths: widths };
}

function colIndexName(name: string) {
  let n = 0;
  for (const char of name.toUpperCase()) n = n * 26 + (char.charCodeAt(0) - 64);
  return n - 1;
}

export function mergeSelection(sheet: Sheet, r1: number, c1: number, r2: number, c2: number): Sheet {
  const merges = [...(sheet.merges || []), { r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) }];
  return { ...sheet, merges };
}

export function optionsFor(sheet: Sheet, ref: string) {
  return sheet.validations?.find((item) => expandRange(item.range).includes(ref))?.options;
}

export type { CellValue };
