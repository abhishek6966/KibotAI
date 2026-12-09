import { BorderStyle, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type Inline = { text: string; bold?: boolean; italic?: boolean };
export type DocBlock =
  | { kind: "h1" | "h2" | "h3" | "p" | "li"; inlines: Inline[] }
  | { kind: "table"; rows: string[][] };

const INLINE = /(\*\*\*[^*]+?\*\*\*|\*\*[^*]+?\*\*|__[^_]+?__|(?<!\*)\*[^*\n]+?\*(?!\*)|(?<!_)_[^_\n]+?_(?!_))/g;

export function parseInlines(input: string): Inline[] {
  const text = input.replace(/`([^`]+)`/g, "$1");
  const parts: Inline[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push({ text: text.slice(cursor, index) });
    const token = match[0];
    if (token.startsWith("***")) parts.push({ text: token.slice(3, -3), bold: true, italic: true });
    else if (token.startsWith("**") || token.startsWith("__")) parts.push({ text: token.slice(2, -2), bold: true });
    else parts.push({ text: token.slice(1, -1), italic: true });
    cursor = index + token.length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts.filter((part) => part.text.length > 0);
}

function isSeparator(line: string) {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

function splitRow(line: string) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

export function markdownToBlocks(markdown: string): DocBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: DocBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const trimmed = lines[index].trim();
    if (!trimmed) {
      index += 1;
      continue;
    }
    if (trimmed.includes("|") && index + 1 < lines.length && isSeparator(lines[index + 1])) {
      const rows = [splitRow(trimmed)];
      index += 2;
      while (index < lines.length && lines[index].trim().includes("|") && !isSeparator(lines[index])) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }
      blocks.push({ kind: "table", rows });
      continue;
    }
    if (trimmed.startsWith("### ")) blocks.push({ kind: "h3", inlines: parseInlines(trimmed.slice(4)) });
    else if (trimmed.startsWith("## ")) blocks.push({ kind: "h2", inlines: parseInlines(trimmed.slice(3)) });
    else if (trimmed.startsWith("# ")) blocks.push({ kind: "h1", inlines: parseInlines(trimmed.slice(2)) });
    else if (/^[-*] /.test(trimmed)) blocks.push({ kind: "li", inlines: parseInlines(trimmed.slice(2)) });
    else if (/^\d+[.)]\s+/.test(trimmed)) blocks.push({ kind: "li", inlines: parseInlines(trimmed.replace(/^\d+[.)]\s+/, "")) });
    else if (!trimmed.startsWith("```")) blocks.push({ kind: "p", inlines: parseInlines(trimmed) });
    index += 1;
  }
  return blocks;
}

export function markdownTables(markdown: string) {
  return markdownToBlocks(markdown).flatMap((block) => (block.kind === "table" ? [block.rows] : []));
}

function inlineText(inlines: Inline[]) {
  return inlines.map((part) => part.text).join("");
}

export function draftDocument(prompt: string) {
  const title = prompt.replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled note";
  const markdown = [
    `# ${title}`,
    "",
    prompt.trim(),
    "",
    "## What this needs to say",
    "State the decision in the first paragraph. The rest of the page should make that decision easier, not louder.",
    "",
    "## Context",
    "- Who this is for, and what they already know.",
    "- The constraint that actually matters.",
    "- The fact you do not want buried.",
    "",
    "## Recommendation",
    "Choose one path. Name what you will not do. Give the work an owner and a date.",
    "",
    "## Open questions",
    "- What would change this recommendation?",
    "- What can wait until the next draft?",
  ].join("\n");
  return { title, markdown };
}

function runs(inlines: Inline[]) {
  return inlines.map((part) => new TextRun({ text: part.text, bold: part.bold, italics: part.italic }));
}

const hairline = { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB" };
const borders = { top: hairline, bottom: hairline, left: hairline, right: hairline };

export async function markdownToDocx(markdown: string) {
  const blocks = markdownToBlocks(markdown);
  const children = blocks.map((block) => {
    if (block.kind === "table") {
      const width = 9360;
      return new Table({
        width: { size: width, type: WidthType.DXA },
        rows: block.rows.map(
          (row, rowIndex) =>
            new TableRow({
              tableHeader: rowIndex === 0,
              children: row.map(
                (cell) =>
                  new TableCell({
                    width: { size: Math.floor(width / Math.max(row.length, 1)), type: WidthType.DXA },
                    borders,
                    children: [
                      new Paragraph({
                        children: (rowIndex === 0 ? parseInlines(cell).map((part) => ({ ...part, bold: true })) : parseInlines(cell)).map(
                          (part) => new TextRun({ text: part.text, bold: part.bold, italics: part.italic }),
                        ),
                      }),
                    ],
                  }),
              ),
            }),
        ),
      });
    }
    if (block.kind === "h1") return new Paragraph({ children: runs(block.inlines), heading: HeadingLevel.HEADING_1 });
    if (block.kind === "h2") return new Paragraph({ children: runs(block.inlines), heading: HeadingLevel.HEADING_2 });
    if (block.kind === "h3") return new Paragraph({ children: runs(block.inlines), heading: HeadingLevel.HEADING_3 });
    if (block.kind === "li") return new Paragraph({ children: runs(block.inlines), bullet: { level: 0 } });
    return new Paragraph({ children: runs(block.inlines) });
  });
  const doc = new Document({ sections: [{ children: children.length ? children : [new Paragraph(" ")] }] });
  return Packer.toBuffer(doc);
}

export async function markdownToPdf(markdown: string) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([612, 792]);
  let y = 740;
  const draw = (text: string, size: number, face: typeof font) => {
    const words = text.split(/\s+/);
    let line = "";
    const flush = () => {
      if (y < 64) {
        page = pdf.addPage([612, 792]);
        y = 740;
      }
      page.drawText(line, { x: 56, y, size, font: face, color: rgb(0.1, 0.12, 0.16) });
      y -= size + 8;
      line = "";
    };
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (face.widthOfTextAtSize(next, size) > 500) flush();
      line = line ? `${line} ${word}` : word;
    }
    if (line) flush();
  };
  for (const block of markdownToBlocks(markdown)) {
    if (block.kind === "table") {
      y -= 6;
      for (const [rowIndex, row] of block.rows.entries()) {
        draw(row.join("   "), 11, rowIndex === 0 ? bold : font);
      }
      y -= 4;
    } else if (block.kind === "h1") {
      y -= 8;
      draw(inlineText(block.inlines), 22, bold);
      y -= 6;
    } else if (block.kind === "h2" || block.kind === "h3") {
      y -= 6;
      draw(inlineText(block.inlines), block.kind === "h2" ? 15 : 13, bold);
    } else if (block.kind === "li") draw(`•  ${inlineText(block.inlines)}`, 12, font);
    else draw(inlineText(block.inlines), 12, font);
  }
  return Buffer.from(await pdf.save());
}
