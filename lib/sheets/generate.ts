import { a1 } from "@/lib/sheets/formula";
import { applySort, emptySheet, type ChartSpec, type Sheet, type Workbook } from "@/lib/sheets/workbook";
import { repairWorkbook } from "@/lib/sheets/validate";

function put(sheet: Sheet, row: number, col: number, value: string | number, extra: Partial<Sheet["cells"][string]> = {}) {
  const ref = a1(col, row);
  if (typeof value === "string" && value.startsWith("=")) sheet.cells[ref] = { f: value.slice(1), style: { bold: extra.style?.bold, format: extra.style?.format, fill: extra.style?.fill, align: extra.style?.align, border: true }, ...extra };
  else sheet.cells[ref] = { v: value, style: { bold: extra.style?.bold, format: extra.style?.format, fill: extra.style?.fill, align: extra.style?.align, border: true }, ...extra };
}

function header(sheet: Sheet, row: number, labels: string[]) {
  labels.forEach((label, col) => put(sheet, row, col, label, { style: { bold: true, fill: "#ecfdf5", align: "center" } }));
}

export function generateWorkbook(prompt: string): Workbook {
  const text = prompt.replace(/\s+/g, " ").trim().toLowerCase();
  const title = prompt.replace(/\s+/g, " ").trim().slice(0, 80) || "Workbook";
  let book: Workbook;
  if (/invoice|bill/.test(text)) book = invoice(title);
  else if (/budget/.test(text)) book = budget(title);
  else if (/inventory|stock/.test(text)) book = inventory(title);
  else if (/payroll|salary/.test(text)) book = payroll(title);
  else if (/timetable|schedule/.test(text)) book = timetable(title);
  else if (/loan|emi|mortgage/.test(text)) book = loan(title);
  else if (/gantt|project plan/.test(text)) book = gantt(title);
  else if (/grade|mark book/.test(text)) book = grades(title);
  else if (/kpi|dashboard/.test(text)) book = kpi(title);
  else if (/sales|tracker/.test(text)) book = sales(title);
  else if (/financial model|p&l|pnl/.test(text)) book = model(title);
  else book = priceList(title, prompt);
  return repairWorkbook(book);
}

function priceList(title: string, prompt: string): Workbook {
  const sheet = emptySheet("Prices", 16, 6);
  header(sheet, 0, ["Item", "Qty", "Unit price", "Line total", "Category"]);
  const items = /linen/.test(prompt.toLowerCase())
    ? [["Washed linen sheet", 2, 48, "Bedding"], ["Napkin set", 4, 12, "Table"], ["Guest towel", 3, 18, "Bath"]]
    : [["Item A", 2, 40, "Core"], ["Item B", 5, 15, "Core"], ["Item C", 1, 90, "Add-on"]];
  items.forEach((item, i) => {
    const r = i + 1;
    put(sheet, r, 0, item[0] as string);
    put(sheet, r, 1, item[1] as number);
    put(sheet, r, 2, item[2] as number, { style: { format: "currency" } });
    put(sheet, r, 3, `=B${r + 1}*C${r + 1}`, { style: { format: "currency" } });
    put(sheet, r, 4, item[3] as string);
  });
  const total = items.length + 1;
  put(sheet, total, 0, "Total", { style: { bold: true } });
  put(sheet, total, 3, `=SUM(D2:D${total})`, { style: { bold: true, format: "currency", fill: "#d1fae5" } });
  sheet.frozenRows = 1;
  sheet.validations = [{ range: "E2:E4", options: ["Bedding", "Table", "Bath", "Core", "Add-on"] }];
  const lookup = emptySheet("Lookup", 8, 3);
  header(lookup, 0, ["Category", "Margin"]);
  put(lookup, 1, 0, "Bedding"); put(lookup, 1, 1, 0.4, { style: { format: "percent" } });
  put(lookup, 2, 0, "Table"); put(lookup, 2, 1, 0.35, { style: { format: "percent" } });
  const charts: ChartSpec[] = [{ type: "bar", title: "Line totals", sheet: "Prices", categories: "A2:A4", values: "D2:D4" }];
  return { title, sheets: [sheet, lookup], charts, active: 0 };
}

function invoice(title: string): Workbook {
  const sheet = emptySheet("Invoice", 18, 6);
  header(sheet, 0, ["Description", "Hours", "Rate", "Amount"]);
  [["Design", 8, 90], ["Build", 20, 110], ["Review", 4, 80]].forEach((row, i) => {
    put(sheet, i + 1, 0, row[0] as string);
    put(sheet, i + 1, 1, row[1] as number);
    put(sheet, i + 1, 2, row[2] as number, { style: { format: "currency" } });
    put(sheet, i + 1, 3, `=B${i + 2}*C${i + 2}`, { style: { format: "currency" } });
  });
  put(sheet, 4, 0, "Subtotal", { style: { bold: true } });
  put(sheet, 4, 3, "=SUM(D2:D4)", { style: { format: "currency", bold: true } });
  put(sheet, 5, 0, "Tax 18%");
  put(sheet, 5, 3, "=D5*0.18", { style: { format: "currency" } });
  put(sheet, 6, 0, "Total", { style: { bold: true } });
  put(sheet, 6, 3, "=D5+D6", { style: { format: "currency", bold: true, fill: "#d1fae5" } });
  return { title, sheets: [sheet], charts: [{ type: "pie", title: "Fees", sheet: "Invoice", categories: "A2:A4", values: "D2:D4" }], active: 0 };
}

function budget(title: string): Workbook {
  const sheet = emptySheet("Budget", 16, 5);
  header(sheet, 0, ["Category", "Planned", "Actual", "Variance"]);
  ["Rent", "Materials", "Payroll", "Ads"].forEach((name, i) => {
    put(sheet, i + 1, 0, name);
    put(sheet, i + 1, 1, [2400, 800, 5200, 400][i], { style: { format: "currency" } });
    put(sheet, i + 1, 2, [2400, 760, 5000, 520][i], { style: { format: "currency" } });
    put(sheet, i + 1, 3, `=C${i + 2}-B${i + 2}`, { style: { format: "currency" } });
  });
  put(sheet, 5, 0, "Total", { style: { bold: true } });
  put(sheet, 5, 1, "=SUM(B2:B5)", { style: { format: "currency", bold: true } });
  put(sheet, 5, 2, "=SUM(C2:C5)", { style: { format: "currency", bold: true } });
  put(sheet, 5, 3, "=C6-B6", { style: { format: "currency", bold: true } });
  return { title, sheets: [sheet], charts: [{ type: "bar", title: "Planned vs actual", sheet: "Budget", categories: "A2:A5", values: "B2:B5" }], active: 0 };
}

function inventory(title: string): Workbook {
  const sheet = emptySheet("Inventory", 16, 6);
  header(sheet, 0, ["SKU", "On hand", "Reorder at", "Need"]);
  [["LN-01", 12, 8], ["LN-02", 3, 10], ["LN-03", 20, 6]].forEach((row, i) => {
    put(sheet, i + 1, 0, row[0] as string);
    put(sheet, i + 1, 1, row[1] as number);
    put(sheet, i + 1, 2, row[2] as number);
    put(sheet, i + 1, 3, `=IF(B${i + 2}<C${i + 2},C${i + 2}-B${i + 2},0)`);
  });
  put(sheet, 4, 0, "Units to order", { style: { bold: true } });
  put(sheet, 4, 3, "=SUM(D2:D4)", { style: { bold: true } });
  return { title, sheets: [sheet], charts: [], active: 0 };
}

function payroll(title: string): Workbook {
  const sheet = emptySheet("Payroll", 16, 6);
  header(sheet, 0, ["Name", "Hours", "Rate", "Gross"]);
  [["Maya", 36, 42], ["Jon", 40, 38], ["Rae", 32, 45]].forEach((row, i) => {
    put(sheet, i + 1, 0, row[0] as string);
    put(sheet, i + 1, 1, row[1] as number);
    put(sheet, i + 1, 2, row[2] as number, { style: { format: "currency" } });
    put(sheet, i + 1, 3, `=B${i + 2}*C${i + 2}`, { style: { format: "currency" } });
  });
  put(sheet, 4, 0, "Total", { style: { bold: true } });
  put(sheet, 4, 3, "=SUM(D2:D4)", { style: { format: "currency", bold: true } });
  return { title, sheets: [sheet], charts: [{ type: "bar", title: "Gross pay", sheet: "Payroll", categories: "A2:A4", values: "D2:D4" }], active: 0 };
}

function timetable(title: string): Workbook {
  const sheet = emptySheet("Timetable", 12, 6);
  header(sheet, 0, ["Time", "Mon", "Tue", "Wed"]);
  ["09:00", "11:00", "14:00"].forEach((time, i) => {
    put(sheet, i + 1, 0, time);
    put(sheet, i + 1, 1, i === 0 ? "Studio" : "Cut");
    put(sheet, i + 1, 2, "Review");
    put(sheet, i + 1, 3, "Ship");
  });
  return { title, sheets: [sheet], charts: [], active: 0 };
}

function loan(title: string): Workbook {
  const sheet = emptySheet("Loan", 16, 4);
  header(sheet, 0, ["Input", "Value"]);
  put(sheet, 1, 0, "Principal"); put(sheet, 1, 1, 250000, { style: { format: "currency" } });
  put(sheet, 2, 0, "Annual rate"); put(sheet, 2, 1, 0.065, { style: { format: "percent" } });
  put(sheet, 3, 0, "Years"); put(sheet, 3, 1, 25);
  put(sheet, 4, 0, "Monthly rate"); put(sheet, 4, 1, "=B3/12", { style: { format: "percent" } });
  put(sheet, 5, 0, "Payments"); put(sheet, 5, 1, "=B4*12");
  put(sheet, 6, 0, "EMI"); put(sheet, 6, 1, "=B2*B5*(1+B5)^B6/((1+B5)^B6-1)", { style: { format: "currency", bold: true } });
  return { title, sheets: [sheet], charts: [], active: 0 };
}

function gantt(title: string): Workbook {
  const sheet = emptySheet("Plan", 16, 6);
  header(sheet, 0, ["Task", "Start week", "Duration", "End"]);
  [["Brief", 1, 1], ["Design", 2, 2], ["Build", 4, 4]].forEach((row, i) => {
    put(sheet, i + 1, 0, row[0] as string);
    put(sheet, i + 1, 1, row[1] as number);
    put(sheet, i + 1, 2, row[2] as number);
    put(sheet, i + 1, 3, `=B${i + 2}+C${i + 2}-1`);
  });
  return { title, sheets: [sheet], charts: [{ type: "bar", title: "Duration", sheet: "Plan", categories: "A2:A4", values: "C2:C4" }], active: 0 };
}

function grades(title: string): Workbook {
  const sheet = emptySheet("Grades", 16, 6);
  header(sheet, 0, ["Student", "Essay", "Exam", "Average"]);
  [["Ada", 88, 91], ["Lin", 76, 84], ["Kai", 94, 90]].forEach((row, i) => {
    put(sheet, i + 1, 0, row[0] as string);
    put(sheet, i + 1, 1, row[1] as number);
    put(sheet, i + 1, 2, row[2] as number);
    put(sheet, i + 1, 3, `=AVERAGE(B${i + 2}:C${i + 2})`);
  });
  put(sheet, 4, 0, "Class avg", { style: { bold: true } });
  put(sheet, 4, 3, "=AVERAGE(D2:D4)", { style: { bold: true } });
  return { title, sheets: [sheet], charts: [], active: 0 };
}

function kpi(title: string): Workbook {
  const sheet = emptySheet("KPI", 14, 5);
  header(sheet, 0, ["Metric", "Value", "Target", "Hit"]);
  [["Orders", 128, 120], ["NPS", 42, 40], ["Refunds", 4, 6]].forEach((row, i) => {
    put(sheet, i + 1, 0, row[0] as string);
    put(sheet, i + 1, 1, row[1] as number);
    put(sheet, i + 1, 2, row[2] as number);
    put(sheet, i + 1, 3, `=IF(B${i + 2}>=C${i + 2},"Yes","No")`);
  });
  return { title, sheets: [sheet], charts: [{ type: "line", title: "Values", sheet: "KPI", categories: "A2:A4", values: "B2:B4" }], active: 0 };
}

function sales(title: string): Workbook {
  const sheet = emptySheet("Sales", 16, 5);
  header(sheet, 0, ["Month", "Units", "Price", "Revenue"]);
  ["Jan", "Feb", "Mar"].forEach((month, i) => {
    put(sheet, i + 1, 0, month);
    put(sheet, i + 1, 1, 20 + i * 4);
    put(sheet, i + 1, 2, 48, { style: { format: "currency" } });
    put(sheet, i + 1, 3, `=B${i + 2}*C${i + 2}`, { style: { format: "currency" } });
  });
  put(sheet, 4, 0, "Total", { style: { bold: true } });
  put(sheet, 4, 3, "=SUM(D2:D4)", { style: { format: "currency", bold: true } });
  return { title, sheets: [sheet], charts: [{ type: "line", title: "Revenue", sheet: "Sales", categories: "A2:A4", values: "D2:D4" }], active: 0 };
}

function model(title: string): Workbook {
  const sheet = emptySheet("P&L", 16, 4);
  header(sheet, 0, ["Line", "Month 1", "Month 2"]);
  put(sheet, 1, 0, "Revenue"); put(sheet, 1, 1, 12000, { style: { format: "currency" } }); put(sheet, 1, 2, 14000, { style: { format: "currency" } });
  put(sheet, 2, 0, "COGS"); put(sheet, 2, 1, 4800, { style: { format: "currency" } }); put(sheet, 2, 2, 5200, { style: { format: "currency" } });
  put(sheet, 3, 0, "Gross"); put(sheet, 3, 1, "=B2-B3", { style: { format: "currency" } }); put(sheet, 3, 2, "=C2-C3", { style: { format: "currency" } });
  return { title, sheets: [sheet], charts: [{ type: "area", title: "Revenue", sheet: "P&L", categories: "B1:C1", values: "B2:C2" }], active: 0 };
}

export function applySheetEdit(book: Workbook, instruction: string): Workbook {
  const text = instruction.toLowerCase();
  const sheet = book.sheets[book.active];
  if (/tax/.test(text) && /18|gst|vat/.test(text)) {
    const next = structuredClone(book) as Workbook;
    const s = next.sheets[next.active];
    const col = 4;
    s.cells[a1(col, 0)] = { v: "Tax 18%", style: { bold: true } };
    for (let r = 1; r < 8; r += 1) {
      if (s.cells[a1(3, r)]?.f || typeof s.cells[a1(3, r)]?.v === "number") {
        s.cells[a1(col, r)] = { f: `D${r + 1}*0.18`, style: { format: "currency" } };
      }
    }
    return repairWorkbook(next);
  }
  if (/sort/.test(text)) {
    const next = structuredClone(book) as Workbook;
    next.sheets[next.active] = applySort(sheet, /price/.test(text) ? 2 : 0);
    return next;
  }
  if (/chart/.test(text)) {
    const next = structuredClone(book) as Workbook;
    next.charts = [...next.charts, { type: "bar", title: "Added chart", sheet: sheet.name, categories: "A2:A4", values: "D2:D4" }];
    return next;
  }
  return book;
}
