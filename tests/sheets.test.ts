import { describe, expect, it } from "vitest";
import { evaluateBook, type BookData } from "@/lib/sheets/formula";
import { generateWorkbook, applySheetEdit } from "@/lib/sheets/generate";
import { formulaIssues, repairWorkbook } from "@/lib/sheets/validate";
import { csvToWorkbook, workbookToCsv, workbookToXlsx, xlsxToWorkbook } from "@/lib/sheets/io";

function book(cells: BookData["sheets"][0]["cells"]): BookData {
  return { sheets: [{ name: "Sheet1", cells }] };
}

describe("formula engine", () => {
  it("evaluates arithmetic, SUM, IF, and COUNTIF", () => {
    const values = evaluateBook(
      book({
        A1: { v: 2 },
        A2: { v: 5 },
        A3: { f: "A1*A2" },
        A4: { f: "SUM(A1:A2)" },
        A5: { f: "IF(A3>9,\"yes\",\"no\")" },
        B1: { v: "x" },
        B2: { v: "y" },
        B3: { f: "COUNTIF(B1:B2,\"x\")" },
      }),
    );
    expect(values.Sheet1.A3).toBe(10);
    expect(values.Sheet1.A4).toBe(7);
    expect(values.Sheet1.A5).toBe("yes");
    expect(values.Sheet1.B3).toBe(1);
  });

  it("looks up a table with VLOOKUP", () => {
    const values = evaluateBook(
      book({
        A1: { v: "Bedding" },
        B1: { v: 0.4 },
        A2: { v: "Table" },
        B2: { v: 0.35 },
        C1: { v: "Table" },
        C2: { f: "VLOOKUP(C1,A1:B2,2,FALSE)" },
        C3: { f: "INDEX(A1:B2,2,2)" },
        C4: { f: "MATCH(C1,A1:A2,0)" },
      }),
    );
    expect(values.Sheet1.C2).toBe(0.35);
    expect(values.Sheet1.C3).toBe(0.35);
    expect(values.Sheet1.C4).toBe(2);
  });
});

describe("workbook generation", () => {
  it("builds a linen price list with line totals and a SUM", () => {
    const workbook = generateWorkbook("Ask for a linen price list");
    const sheet = workbook.sheets[0];
    expect(sheet.cells.D2?.f).toBe("B2*C2");
    expect(sheet.cells.D3?.f).toBe("B3*C3");
    const total = Object.entries(sheet.cells).find(([, cell]) => cell.f?.startsWith("SUM("));
    expect(total?.[1].f).toMatch(/SUM\(D2:D/);
    expect(formulaIssues(workbook).filter((item) => item.includes("#NAME"))).toEqual([]);
  });

  it("adds a tax column from a chat edit", () => {
    const workbook = applySheetEdit(generateWorkbook("linen price list"), "add a tax column at 18%");
    expect(Object.values(workbook.sheets[0].cells).some((cell) => cell.f?.includes("0.18"))).toBe(true);
  });
});

describe("xlsx round-trip", () => {
  it("keeps formulas through csv and xlsx", async () => {
    const original = generateWorkbook("invoice");
    const csv = workbookToCsv(original);
    expect(csv).toContain("=B2*C2");
    const fromCsv = csvToWorkbook("round", csv);
    expect(fromCsv.sheets[0].cells.D2?.f).toBe("B2*C2");
    const bytes = await workbookToXlsx(original);
    const back = await xlsxToWorkbook("round", bytes);
    expect(back.sheets[0].cells.D2?.f).toBe("B2*C2");
    expect(repairWorkbook(back).title).toBe("round");
  });
});
