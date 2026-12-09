export type ChatFileKind = "docx" | "pdf" | "xlsx" | "pptx";

export type FilePlan =
  | { ok: true; format: ChatFileKind; body: string; title: string; name: string; ack: string }
  | { ok: false; message: string };

const ASKS = /\b(file|export|download|make|build|create|save|generate|turn|convert)\b/;

/** A person asked for an actual file, not just a studio draft. */
export function requestedFile(text: string): ChatFileKind | null {
  const value = text.toLowerCase();
  const asks = ASKS.test(value);
  if (/\b(pdf)\b/.test(value) && asks) return "pdf";
  if (/\b(xlsx|excel|spreadsheet)\b/.test(value) && asks) return "xlsx";
  if (/\b(pptx|powerpoint)\b/.test(value) && asks) return "pptx";
  if (/\b(docx|\.docx|\.doc\b|word(?:\s+document|\s+file|\s+doc)?|doc file)\b/.test(value) && asks) return "docx";
  if (/\bbuild (a |the )?doc(ument)?( file)?\b/.test(value)) return "docx";
  return null;
}

export function refersToEarlier(text: string) {
  return /\b(it|this|that|these|those|above|reply|message|answer|response|selection)\b/i.test(text);
}

/** Model copy that refuses to make a file. This must never be saved as the file. */
export function isRefusal(text: string) {
  const value = text.trim();
  if (!value) return false;
  if (/copy[\s\S]{0,48}into\s+(?:microsoft\s+)?word/i.test(value)) return true;
  if (/\b(can(?:not|'t|’t)|unable to|don(?:'|’)t have the ability|do not have the ability)\b[\s\S]{0,140}\b(binary files?|\.docx|docx|word document|create (?:or send )?(?:a |the )?files?)/i.test(value)) {
    return true;
  }
  if (
    value.length < 900 &&
    /\b(can(?:not|'t|’t)|unable to|won(?:'|’)t)\b[\s\S]{0,80}\b(create|generate|send|produce|attach)\b[\s\S]{0,48}\b(binary|file|docx|document|pdf|spreadsheet)\b/i.test(value)
  ) {
    return true;
  }
  return false;
}

export function acceptFileBody(text: string | null | undefined) {
  const value = text?.trim() ?? "";
  if (!value || isRefusal(value)) return null;
  return value;
}

export function fileAck(format: ChatFileKind) {
  if (format === "docx") return "Here is your Word document.";
  if (format === "pdf") return "Here is your PDF.";
  if (format === "xlsx") return "Here is your spreadsheet.";
  return "Here is your presentation.";
}

export const FILE_TOOL_INSTRUCTION = [
  "KibotAI creates Word, PDF, Excel, and PowerPoint files itself.",
  "Never refuse a file request, never say you cannot create binary files, and never tell the person to copy text into Word.",
  "You only supply the content. Reply with nothing except this block:",
  ":::create_file",
  '{"format":"docx","title":"Short topic","content_markdown":"markdown body with headings, lists, and tables"}',
  ":::",
  "format is docx, pdf, xlsx, or pptx. title is a short topic, not a sentence and not an apology.",
].join("\n");

const STOP = new Set(
  "this that with from about their there which would could should have been were they them your into file document overview people other when what where while after before because these those into just also more than then some only very into each both such into".split(
    /\s+/,
  ),
);

export function topicTitle(markdown: string) {
  const heading = markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /^#{1,3}\s+\S/.test(line) && !isRefusal(line));
  if (heading) {
    const text = heading.replace(/^#{1,3}\s+/, "").trim();
    if (text && text.length <= 80) return shapeTitle(text);
  }
  return shapeTitle(keywordTopic(markdown));
}

function shapeTitle(text: string) {
  const words = text
    .replace(/[*_`>#]/g, "")
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9'-]/gi, ""))
    .filter(Boolean)
    .slice(0, 6);
  if (!words.length) return "Overview";
  if (words.length === 1) {
    const word = words[0];
    const titled = word[0].toUpperCase() + word.slice(1);
    return titled.toLowerCase().endsWith("overview") ? titled : `${titled}-Overview`;
  }
  return words.map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}

function keywordTopic(markdown: string) {
  const counts = new Map<string, number>();
  for (const word of markdown.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []) {
    if (STOP.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  return top ? top[0].toUpperCase() + top.slice(1) : "Overview";
}

export function fileName(title: string, format: ChatFileKind) {
  const slug = title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 48) || "Overview";
  return `${slug}.${format}`;
}

export function extractFileContent(modelOutput: string, fallback: ChatFileKind) {
  if (isRefusal(modelOutput)) return null;
  const fenced = modelOutput.match(/:::create_file\s*([\s\S]*?)\s*:::/i);
  const jsonText = fenced?.[1] ?? modelOutput.match(/```(?:json)?\s*(\{[\s\S]*?"content_markdown"[\s\S]*?\})\s*```/i)?.[1];
  if (jsonText) {
    try {
      const parsed = JSON.parse(jsonText) as { format?: string; title?: string; content_markdown?: string };
      const body = acceptFileBody(parsed.content_markdown);
      if (!body) return null;
      const format = parsed.format === "pdf" || parsed.format === "xlsx" || parsed.format === "pptx" || parsed.format === "docx" ? parsed.format : fallback;
      const title = parsed.title && !isRefusal(parsed.title) ? shapeTitle(parsed.title) : topicTitle(body);
      return { format, title, body };
    } catch {
      return null;
    }
  }
  const body = acceptFileBody(modelOutput);
  if (!body) return null;
  return { format: fallback, title: topicTitle(body), body };
}

/**
 * Referential requests ("build a doc for it") use the earlier reply or the selection.
 * A refusal, including one the model just produced, is never the file body.
 */
export function resolveChatFile(input: { request: string; earlier: string[]; quote?: string | null; modelOutput?: string | null }): FilePlan {
  const format = requestedFile(input.request);
  if (!format) return { ok: false, message: "That message is not a file request." };
  if (refersToEarlier(input.request)) {
    const quoted = acceptFileBody(input.quote);
    const earlier = [...input.earlier].reverse().map((item) => acceptFileBody(item)).find((item): item is string => Boolean(item)) ?? null;
    const body = quoted && quoted.length >= 40 ? quoted : earlier;
    if (!body) return { ok: false, message: "There isn't an earlier reply to put in that file." };
    const title = topicTitle(body);
    return { ok: true, format, body, title, name: fileName(title, format), ack: fileAck(format) };
  }
  const extracted = input.modelOutput ? extractFileContent(input.modelOutput, format) : null;
  if (!extracted) return { ok: false, message: "KibotAI couldn't build that file. Ask again and name the topic." };
  return {
    ok: true,
    format: extracted.format,
    body: extracted.body,
    title: extracted.title,
    name: fileName(extracted.title, extracted.format),
    ack: fileAck(extracted.format),
  };
}
