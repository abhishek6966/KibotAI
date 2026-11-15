import { prisma } from "@/lib/db";
import { acceptFileBody, fileName, topicTitle, type ChatFileKind } from "@/lib/chat/files";
import { markdownTables, markdownToDocx, markdownToPdf } from "@/lib/docs/export";
import { sheetsToXlsx } from "@/lib/sheets/xlsx";
import { deckToPptx } from "@/lib/slides/pptx";
import type { SlideOutline } from "@/lib/slides/outline";
import { saveMedia } from "@/lib/server/store";
import { uid } from "@/lib/utils";

const MIME: Record<ChatFileKind, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

function slidesFromMarkdown(markdown: string, title: string): SlideOutline[] {
  const chunks = markdown.split(/\n(?=#{1,2}\s)/).map((chunk) => chunk.trim()).filter(Boolean);
  const slides = (chunks.length ? chunks : [markdown]).map((chunk, index) => {
    const lines = chunk.split(/\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("|") && !/^\|?\s*:?-{3,}/.test(line));
    const heading = (lines[0] ?? title).replace(/^#{1,3}\s+/, "").slice(0, 80);
    const bullets = lines
      .slice(1)
      .map((line) => line.replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, ""))
      .filter(Boolean)
      .slice(0, 6);
    return { id: `slide_${index + 1}`, title: heading || title, bullets: bullets.length ? bullets : [heading || title], notes: "" };
  });
  return slides.slice(0, 12);
}

export async function buildChatFile(userId: string, content: string, format: ChatFileKind, title?: string) {
  const body = acceptFileBody(content);
  if (!body) throw new Error("That reply cannot be saved as a file.");
  const topic = title && !/^(i |sorry\b)/i.test(title) ? title : topicTitle(body);
  const name = fileName(topic, format);
  let bytes: Buffer;
  if (format === "docx") bytes = Buffer.from(await markdownToDocx(body));
  else if (format === "pdf") bytes = Buffer.from(await markdownToPdf(body));
  else if (format === "xlsx") {
    const tables = markdownTables(body);
    const sheets = tables.length
      ? tables.map((rows, index) => ({ name: tables.length === 1 ? topic.slice(0, 31) : `Table ${index + 1}`, rows }))
      : [{ name: "Notes", rows: body.split(/\n/).filter(Boolean).map((line) => [line.replace(/^[-*#]\s*/, "")]) }];
    bytes = Buffer.from(await sheetsToXlsx(sheets));
  } else {
    bytes = await deckToPptx({ title: topic, slides: slidesFromMarkdown(body, topic), theme: "Linen", size: "Standard" });
  }
  const id = uid();
  const relative = await saveMedia(userId, id, `.${format}`, bytes);
  const item = await prisma.libraryItem.create({
    data: {
      userId,
      kind: format,
      title: name,
      href: `/api/media/${id}`,
      preview: null,
      refId: id,
      metaJson: JSON.stringify({ path: relative, mime: MIME[format], name }),
    },
  });
  return { name, href: `/api/media/${item.id}`, mime: MIME[format] };
}
