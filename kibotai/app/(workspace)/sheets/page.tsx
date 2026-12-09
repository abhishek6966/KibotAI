"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, Composer, ComposerField } from "@/components/ui/bits";
import { StudioHero } from "@/components/studios/hero";

const STARTER = [
  ["Item", "Qty", "Price"],
  ["Linen sheet", "2", "48"],
  ["Napkin set", "4", "12"],
  ["Total", "", "=B2*C2"],
];

export default function SheetsPage() {
  const [grid, setGrid] = useState(STARTER);
  const [note, setNote] = useState("");

  function setCell(row: number, col: number, value: string) {
    setGrid((current) => current.map((line, r) => r === row ? line.map((cell, c) => c === col ? value : cell) : line));
  }

  return (
    <div className="pb-10">
      <StudioHero scene="sheets" title="Sheets" subtitle="A grid, not a text box. Formulas stay formulas until you export.">
        <Composer className="p-3">
          <ComposerField value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ask for a linen price list" aria-label="Sheet brief" />
        </Composer>
      </StudioHero>
      <Card className="mx-auto mt-6 max-w-3xl overflow-auto">
        <table className="w-full border-collapse text-sm">
          <tbody>
            {grid.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c} className="border border-line p-0">
                    <input aria-label={`${String.fromCharCode(65 + c)}${r + 1}`} value={cell} onChange={(event) => setCell(r, c, event.target.value)} className="h-10 w-full bg-transparent px-2 outline-none focus:outline-none" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <Button className="mt-3" onClick={async () => {
          const table = grid.map((line) => line.map((cell) => {
            const value = cell.trim();
            return value.startsWith("=") || value === "" || Number.isNaN(Number(value)) ? value : Number(value);
          }));
          const response = await fetch("/api/sheets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: table, note }) });
          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = "kibotai.xlsx";
          link.click();
        }}>Download xlsx</Button>
      </Card>
    </div>
  );
}
