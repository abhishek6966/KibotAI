import JSZip from "jszip";

export type ImportedSlide = { title: string; bullets: string[]; images?: { name: string; mime: string }[] };
export type ImportedImage = { name: string; mime: string; bytes: Buffer };

export async function importPptx(bytes: Buffer): Promise<ImportedSlide[]> {
  const detailed = await importPptxDetailed(bytes);
  return detailed.slides;
}

export async function importPptxDetailed(bytes: Buffer): Promise<{ slides: ImportedSlide[]; images: ImportedImage[] }> {
  const zip = await JSZip.loadAsync(bytes);
  const images: ImportedImage[] = [];
  for (const name of Object.keys(zip.files).filter((item) => item.startsWith("ppt/media/"))) {
    const file = zip.file(name);
    if (!file || file.dir) continue;
    const mime = name.endsWith(".png") ? "image/png" : name.endsWith(".jpg") || name.endsWith(".jpeg") ? "image/jpeg" : "application/octet-stream";
    images.push({ name: name.split("/").pop() || name, mime, bytes: Buffer.from(await file.async("uint8array")) });
  }
  const names = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const slides: ImportedSlide[] = [];
  for (const name of names) {
    const xml = await zip.file(name)!.async("string");
    const relXml = await zip.file(name.replace("ppt/slides/", "ppt/slides/_rels/") + ".rels")?.async("string");
    const linked = new Set<string>();
    if (relXml) {
      for (const match of relXml.matchAll(/Target="([^"]+)"/g)) {
        const fileName = match[1].split("/").pop();
        if (fileName) linked.add(fileName);
      }
    }
    const texts = [...xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((match) => decode(match[1])).filter(Boolean);
    const used = images.filter((image) => xml.includes(image.name) || linked.has(image.name)).map((image) => ({ name: image.name, mime: image.mime }));
    if (!texts.length && !used.length) continue;
    slides.push({ title: (texts[0] || "Imported slide").slice(0, 75), bullets: texts.slice(1, 7), ...(used.length ? { images: used } : {}) });
  }
  return { slides, images };
}

/** Pulls literal PDF text operators. Compressed streams stay unread. */
export function extractPdfText(bytes: Buffer) {
  const raw = bytes.toString("latin1");
  const parts = [...raw.matchAll(/\(((?:\\\)|[^)]){1,200})\)\s*Tj/g)].map((match) => decode(match[1].replace(/\\([()\\])/g, "$1")));
  return parts.filter(Boolean);
}

export type WorkbookSheet = { name: string; rows: string[][] };

export async function importWorkbook(bytes: Buffer): Promise<WorkbookSheet[]> {
  const zip = await JSZip.loadAsync(bytes);
  const shared = await zip.file("xl/sharedStrings.xml")?.async("string");
  const strings = shared ? [...shared.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => decode(match[1])) : [];
  const workbook = await zip.file("xl/workbook.xml")?.async("string");
  const named = workbook
    ? [...workbook.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)].map((match) => ({ name: decode(match[1]), id: match[2] }))
    : [];
  const rels = await zip.file("xl/_rels/workbook.xml.rels")?.async("string");
  const targets = new Map<string, string>();
  if (rels) {
    for (const match of rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) targets.set(match[1], match[2]);
  }
  const files = Object.keys(zip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort();
  const sheets = named.length
    ? named.map((sheet) => ({ name: sheet.name, file: `xl/${(targets.get(sheet.id) || "").replace(/^\//, "")}` })).filter((sheet) => zip.file(sheet.file))
    : files.map((file, index) => ({ name: `Sheet ${index + 1}`, file }));
  const out: WorkbookSheet[] = [];
  for (const sheet of sheets) {
    const xml = await zip.file(sheet.file)!.async("string");
    const rows: string[][] = [];
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells: string[] = [];
      for (const cell of row[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
        const ref = cell[2].match(/<v>([^<]*)<\/v>/)?.[1] ?? "";
        cells.push(cell[1].includes('t="s"') ? strings[Number(ref)] || "" : ref);
      }
      if (cells.length) rows.push(cells);
    }
    out.push({ name: sheet.name, rows });
  }
  return out;
}

export async function importXlsx(bytes: Buffer, sheetName?: string): Promise<string[][]> {
  const sheets = await importWorkbook(bytes);
  const picked = sheetName ? sheets.find((sheet) => sheet.name === sheetName) : sheets[0];
  return picked?.rows ?? [];
}

export function rowsToCsv(rows: string[][]) {
  return rows.map((row) => row.map((cell) => cell.replaceAll(",", " ")).join(",")).join("\n");
}

function decode(value: string) {
  return value.replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").trim();
}
