export const SKILL_IDS = [
  "slides",
  "docx",
  "pdf",
  "xlsx",
  "frontend",
  "canvas",
  "brand",
  "mcp",
  "reverse",
  "research",
  "video",
  "web",
  "quality",
] as const;

export type SkillId = (typeof SKILL_IDS)[number];

/**
 * Short on-demand packs. Each one is loaded only when the task matches.
 * Sources, distilled (not copied verbatim): Anthropic pptx/docx/pdf/xlsx/frontend-design/
 * canvas-design/algorithmic-art/web-artifacts-builder/mcp-builder, and morluto/rea
 * for analysis method only. Anthropic's own brand colors are not applied here.
 * REA instrumentation, exploit, firmware-extraction, and installer steps are omitted.
 */
const PACKS: Record<SkillId, string> = {
  slides: `Slides: one idea per slide and a title that still makes sense alone. Set the deck size before drawing. Colors are hex without a leading #. Do not share one style object across shapes. Bullets are real list items, not a typed bullet character. Speaker notes are notes, not text on the slide. Vary the layout. Prefer a native chart over a picture of a chart. Keep a clear accent and plenty of quiet space.`,
  docx: `Documents: US Letter unless asked otherwise. One paragraph per line, never a raw newline inside a run. Lists use real numbering, not a typed bullet. Tables set both the table width and each cell width. Page breaks sit inside a paragraph. Headings use real heading levels so a contents list can see them. Say what you assumed.`,
  pdf: `PDF: read page by page, keep the page count, and do not invent text that was not extracted. When writing, wrap lines, leave margins, and put the title on the first page. Merging keeps page order. Do not claim a form was filed if you only drew the text.`,
  xlsx: `Spreadsheets: put formulas in cells (=SUM(...)) instead of pasting a calculated total. Name every assumption beside the table. Match headers the user asked for. Prefer SUM, INDEX, MATCH, and IFERROR. Do not use XLOOKUP or FILTER. A clean file can still have the wrong range, so check a couple of cells by hand.`,
  frontend: `Web design: design for this brief, not a generic template. One memorable element, everything else quiet. Type has a scale and a line length under about 80 characters. Motion only when it explains a change, and honor reduced motion. Visible focus, real copy, one primary action, and a mobile layout. Errors say what happened and how to fix it.`,
  canvas: `Images and posters: original work only. Decide the composition first: form, space, color, scale. Keep words few and necessary. Do not copy a living artist's style. Export the actual pixels, and say if a step was a local edit rather than a model.`,
  brand: `Brand: use this product's own name, mark, and tokens. Do not apply another company's colors or type unless the user pastes that brand and asks for it. Keep the mark clear of clutter. The same name is used in the interface and in exports.`,
  mcp: `MCP: tools should map to real tasks, with stable action names, small results, and errors that say what to do next. Paginate large lists. Do not invent a tool that is not actually connected.`,
  reverse: `Reverse engineering: only binaries and apps the person owns or may inspect. This pack is KibotAI's own method, not a copy of another product. Separate what you observed, what you inferred, and what you do not know. Start with a short inventory. Do not guess behavior from a filename or a string. Reading static code does not prove what a run did. Do not widen the target. For a site, describe the layout, type, color, and components you can actually see. For an API, describe only requests the user supplied. Never ask for secrets, bypass access controls, or provide attack procedures. If the source is already available, read the source.`,
  research: `Research: split the question into a few subquestions, search, then read. Every claim needs a source or an explicit unknown. Synthesize. Note where sources disagree. Do not paste whole pages.`,
  video: `Video: name the shot, the subject, the action, and the length. Edit toward one beginning and one end. Captions must stay readable. Do not say a clip rendered until a file exists. Trim and order before you restyle.`,
  web: `Websites: the first screen does one job, in the brief's own words. Comfortable type, visible focus, one next step, and a layout that reflows. Forms that do not submit anywhere must say so. Buttons are real buttons. Escape closes overlays. Do not submit while an IME composition is active.`,
  quality: `Build quality: keep components focused and the design on the product's tokens. Every button has an accessible name and type=button unless it submits a form. Icon-only controls use aria-label. Pressed state does not change layout size. Do not treat Enter or Escape as a command while an IME is composing (isComposing or keyCode 229). Overlays close on Escape and return focus. Hit WCAG contrast, keep 44px targets, and reserve space so layout does not jump. Measure before you chase speed: avoid N+1 queries, code-split heavy editors, and give images width, height, and lazy loading below the fold. Validate input at the boundary. Load only the context this task needs.`,
};

function collectSkillIds(prompt: string): SkillId[] {
  const text = prompt.toLowerCase();
  const ids: SkillId[] = [];
  const add = (id: SkillId, pattern: RegExp) => {
    if (pattern.test(text)) ids.push(id);
  };
  add("reverse", /\b(reverse[\s-]?engineer|disassembl|decompile|binary analysis|how (?:this|the) (?:api|site|binary|app) works)\b/);
  add("research", /\b(research|sources|cite|citation|deep dive)\b/);
  add("slides", /\b(slide|slides|deck|pptx|presentation)\b/);
  add("docx", /\b(docx|word document|memo|letter)\b/);
  add("pdf", /\bpdf\b/);
  add("xlsx", /\b(xlsx|spreadsheet|workbook|csv)\b/);
  add("frontend", /\b(landing page|frontend|web page|interface design)\b/);
  add("web", /\b(website|web site|homepage)\b/);
  add("canvas", /\b(poster|canvas|artwork|illustration)\b/);
  add("brand", /\bbrand (?:kit|guide|guidelines|mark)\b/);
  add("mcp", /\bmcp\b|model context protocol/);
  add("video", /\b(video|storyboard|shot list)\b/);
  const unique = [...new Set(ids)];
  if (unique.some((id) => id === "web" || id === "frontend" || id === "canvas") && !unique.includes("quality")) unique.push("quality");
  return unique;
}

export function skillForPrompt(prompt: string): SkillId[] {
  return collectSkillIds(prompt).slice(0, 2);
}

export type SkillPack = { name: string; description: string; body: string };

/**
 * Short original packs for assistant work. Not copied from the Anthropic skill repos.
 * They describe limits: what a connector may read, that cron is not approval, that a
 * draft is saved before it is sent, that a media file is real only after it exists,
 * and that a meeting lists only the people who were named.
 */
const ASSISTANT_PACKS: { name: string; description: string; body: string; pattern: RegExp }[] = [
  {
    name: "connectors",
    description: "A connector may read only the paired account and the fields this task needs.",
    body: "Connectors: Read only what the paired account allows, and only the fields this task needs. Name that source. If nothing is paired, say so. Do not invent a mailbox, calendar, or file.",
    pattern: /\b(connectors?|gmail|inbox|mailbox|calendar|slack|google drive)\b/,
  },
  {
    name: "routines",
    description: "A cron schedule runs a prompt. It is not approval.",
    body: "Routines: A cron schedule runs a saved prompt on the agent. The schedule is not approval to send, pay, delete, or publish. Those still wait for the person.",
    pattern: /\b(routines?|cron)\b/,
  },
  {
    name: "drafts",
    description: "Save the draft before it is sent.",
    body: "Drafts: Save the message before it is sent. Show the saved draft. Do not send, post, or submit it until the person asks. A draft is not a sent message.",
    pattern: /\b(drafts?|unsent|save before send)\b/,
  },
  {
    name: "media",
    description: "Do not claim a file exists until it does.",
    body: "Media: Do not claim a file, URL, or render exists until the studio has saved one. If the key for that job is missing, say that instead of describing a finished file.",
    pattern: /\b(images?|videos?|media|png|mp4|render)\b/,
  },
  {
    name: "meetings",
    description: "Agenda and decisions, with only the attendees who were named.",
    body: "Meetings: Write the agenda, the decision needed, and only the attendees the person named. Do not invent people, quotes, or votes.",
    pattern: /\b(meetings?|agenda|attendees?|standup)\b/,
  },
];

function describePack(body: string) {
  const match = body.match(/^.*?[.](?=\s|$)/);
  return match ? match[0] : body;
}

/** At most three packs for this prompt, each with a name, a short description, and a body. */
export function matchSkillPacks(prompt: string): SkillPack[] {
  const packs: SkillPack[] = collectSkillIds(prompt).map((id) => ({
    name: id,
    description: describePack(PACKS[id]),
    body: PACKS[id],
  }));
  const text = prompt.toLowerCase();
  for (const pack of ASSISTANT_PACKS) {
    if (packs.length >= 3) break;
    if (packs.some((item) => item.name === pack.name)) continue;
    if (pack.pattern.test(text)) packs.push({ name: pack.name, description: pack.description, body: pack.body });
  }
  return packs.slice(0, 3);
}

export function skillText(ids: SkillId[]) {
  return ids.map((id) => PACKS[id]).join("\n\n");
}

export function packBody(id: SkillId) {
  return PACKS[id];
}
