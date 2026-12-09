import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { redact } from "@/lib/redact";
import { jsonParse, slugify, uid } from "@/lib/utils";
import { designDeckLocal } from "@/lib/slides/engine/local";
import { restoreDesignedDeck } from "@/lib/slides/engine/sanitize";
import { themeIdFromName } from "@/lib/slides/engine/themes";
import { persistDesignedDeck } from "@/lib/slides/engine/storage";
import { generateSite, questionsFor, siteName } from "@/lib/sites/generate";
import { ensureSearch } from "@/lib/server/memory";

const SECRET_ASSIGNMENT = /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|secret)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|`[^`]*`|[^\s,;]+)/gi;
const SECRET_FILE = /(^|[/.])\.env(?:\..*)?$|secret|credential|private.?key|id_rsa/i;

function safeText(value: string) {
  return redact(value).replace(SECRET_ASSIGNMENT, "$1$2[redacted]");
}

function termsFor(query: string) {
  const stopWords = new Set([
    "about", "agent", "agents", "all", "and", "can", "chat", "chats", "conversation", "conversations",
    "did", "find", "for", "from", "give", "have", "help", "history", "i", "in", "it", "me", "my",
    "of", "on", "please", "project", "show", "summary", "the", "this", "to", "what", "where", "which",
    "with", "you", "app", "data", "everything", "latest", "list", "overview", "recent", "workspace",
  ]);
  return [...new Set(query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}_-]{1,}/gu) ?? [])]
    .filter((term) => !stopWords.has(term))
    .slice(0, 6);
}

function matchingTerms(terms: string[], fields: string[]) {
  return terms.flatMap((term) => fields.map((field) => ({ [field]: { contains: term } })));
}

function excerpt(value: string, limit = 900) {
  const text = safeText(value).replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

const projectFileName = z.string().trim().min(1).max(160).refine((name) => {
  const normalized = name.replace(/\\/g, "/");
  return !normalized.startsWith("/")
    && !/^[a-z]:/i.test(normalized)
    && !normalized.split("/").includes("..")
    && !normalized.includes("\0")
    && !SECRET_FILE.test(normalized);
}, "Project file names must stay inside the project and cannot target secret files.");
const websiteFileName = z.string().trim().min(1).max(200).refine((name) => {
  const normalized = name.replace(/\\/g, "/");
  return !normalized.startsWith("/")
    && !/^[a-z]:/i.test(normalized)
    && !normalized.split("/").includes("..")
    && !normalized.includes("\0")
    && !SECRET_FILE.test(normalized);
}, "Website files must be safe relative paths.");
const websiteFiles = z.record(websiteFileName, z.string().max(100_000)).refine((files) =>
  Object.keys(files).length <= 50 && Object.values(files).reduce((total, content) => total + content.length, 0) <= 500_000,
"Website edits are limited to 50 files and 500,000 characters.");

type WorkspaceSection = { label: string; entries: string[] };

function renderSections(sections: WorkspaceSection[]) {
  const output = sections
    .filter((section) => section.entries.length)
    .map((section) => `## ${section.label}\n${section.entries.map((entry) => `- ${entry}`).join("\n")}`)
    .join("\n\n");
  return output.length > 7600 ? `${output.slice(0, 7600)}\n[Workspace results truncated.]` : output || "No matching user-owned workspace content was found.";
}

export async function searchWorkspace(userId: string, query: string) {
  const terms = termsFor(query);
  const noTerms = terms.length === 0;
  const take = noTerms ? 4 : 5;
  const [conversations, agents, documents, decks, websites, projects, routines, facts, skills, jobs, teamRuns, library, agentMessages] = await Promise.all([
    prisma.conversation.findMany({
      where: {
        userId,
        ...(noTerms ? {} : { OR: terms.flatMap((term) => [
          { title: { contains: term } },
          { summary: { contains: term } },
          { messages: { some: { content: { contains: term } } } },
        ]) }),
      },
      select: {
        id: true, title: true, kind: true, summary: true, activityAt: true,
        messages: {
          ...(noTerms ? {} : { where: { OR: matchingTerms(terms, ["content"]) } }),
          select: { role: true, content: true },
          orderBy: { createdAt: "desc" },
          take: 4,
        },
      },
      orderBy: { activityAt: "desc" },
      take,
    }),
    prisma.agent.findMany({
      where: {
        userId,
        ...(noTerms ? {} : { OR: [
          ...matchingTerms(terms, ["name", "description", "instructions"]),
          { memories: { some: { OR: matchingTerms(terms, ["content"]) } } },
        ] }),
      },
      select: { id: true, name: true, description: true, instructions: true, memories: { select: { content: true }, orderBy: { createdAt: "desc" }, take: 2 } },
      orderBy: { createdAt: "desc" },
      take,
    }),
    prisma.document.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["title", "prompt", "markdown"]) }) },
      select: { id: true, title: true, prompt: true, markdown: true, activityAt: true },
      orderBy: { activityAt: "desc" },
      take,
    }),
    prisma.deck.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["title", "prompt", "outlineJson"]) }) },
      select: { id: true, title: true, prompt: true, outlineJson: true, activityAt: true },
      orderBy: { activityAt: "desc" },
      take,
    }),
    prisma.website.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["name", "brief", "filesJson"]) }) },
      select: { id: true, name: true, slug: true, brief: true, status: true, published: true, filesJson: true },
      orderBy: { activityAt: "desc" },
      take,
    }),
    prisma.project.findMany({
      where: {
        userId,
        ...(noTerms ? {} : { OR: [
          ...matchingTerms(terms, ["name", "description"]),
          { files: { some: { OR: matchingTerms(terms, ["name", "content"]) } } },
        ] }),
      },
      select: {
        id: true, name: true, description: true,
        files: { select: { id: true, name: true, content: true }, orderBy: { createdAt: "desc" }, take: 3 },
      },
      orderBy: { activityAt: "desc" },
      take,
    }),
    prisma.routine.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["prompt", "cron"]) }) },
      select: { id: true, prompt: true, cron: true, enabled: true },
      orderBy: { createdAt: "desc" },
      take,
    }),
    prisma.userFact.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["content"]) }) },
      select: { id: true, content: true },
      orderBy: { createdAt: "desc" },
      take,
    }),
    prisma.skill.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["name", "description", "body"]) }) },
      select: { id: true, name: true, description: true, body: true },
      orderBy: { createdAt: "desc" },
      take,
    }),
    prisma.job.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["title", "payload", "progress", "result", "logJson"]) }) },
      select: { id: true, title: true, state: true, progress: true, result: true },
      orderBy: { updatedAt: "desc" },
      take,
    }),
    prisma.teamRun.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["goal", "result", "feedJson"]) }) },
      select: { id: true, goal: true, status: true, result: true },
      orderBy: { updatedAt: "desc" },
      take,
    }),
    prisma.libraryItem.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["kind", "title", "preview", "metaJson"]) }) },
      select: { id: true, kind: true, title: true, preview: true },
      orderBy: { activityAt: "desc" },
      take,
    }),
    prisma.agentMessage.findMany({
      where: { userId, ...(noTerms ? {} : { OR: matchingTerms(terms, ["fromName", "toName", "kind", "body"]) }) },
      select: { id: true, fromName: true, toName: true, kind: true, body: true },
      orderBy: { createdAt: "desc" },
      take,
    }),
  ]);

  const sections: WorkspaceSection[] = [
    {
      label: "Chats and agent conversations",
      entries: conversations.map((item) => {
        const messages = [...item.messages].reverse().map((message) => `${message.role}: ${excerpt(message.content, 320)}`).join(" | ");
        return `${item.title} (${item.kind}; ${item.id})${item.summary ? `\n  Summary: ${excerpt(item.summary, 500)}` : ""}${messages ? `\n  Recent messages: ${messages}` : ""}`;
      }),
    },
    {
      label: "Agents and memories",
      entries: agents.map((item) => `${item.name} (${item.id}): ${excerpt(item.description || item.instructions, 320)}${item.memories.length ? `\n  Memories: ${item.memories.map((memory) => excerpt(memory.content, 180)).join(" | ")}` : ""}`),
    },
    { label: "Documents", entries: documents.map((item) => `${item.title} (${item.id}): ${excerpt(item.markdown || item.prompt)}`) },
    { label: "Slide decks", entries: decks.map((item) => `${item.title} (${item.id}): ${excerpt(item.prompt)}\n  Outline: ${excerpt(item.outlineJson, 420)}`) },
    {
      label: "Websites",
      entries: websites.map((item) => {
        const files = jsonParse<Record<string, string>>(item.filesJson, {});
        const snippets = Object.entries(files)
          .filter(([name, content]) => !SECRET_FILE.test(name) && terms.length > 0 && terms.some((term) => `${name} ${content}`.toLowerCase().includes(term)))
          .slice(0, 3)
          .map(([name, content]) => `${name}: ${excerpt(content, 260)}`);
        return `${item.name} (${item.id}; /s/${item.slug}; ${item.status}${item.published ? "; published" : ""}): ${excerpt(item.brief, 300)}${snippets.length ? `\n  Files: ${snippets.join(" | ")}` : ""}`;
      }),
    },
    {
      label: "Projects and files",
      entries: projects.map((item) => `${item.name} (${item.id}): ${excerpt(item.description, 240)}${item.files.length ? `\n  Files: ${item.files.filter((file) => !SECRET_FILE.test(file.name)).map((file) => `${file.name} (${file.id}): ${excerpt(file.content, 260)}`).join(" | ")}` : ""}`),
    },
    { label: "Routines", entries: routines.map((item) => `${item.prompt} (${item.id}; ${item.cron}; ${item.enabled ? "enabled" : "disabled"})`) },
    { label: "Saved user facts", entries: facts.map((item) => `${item.id}: ${excerpt(item.content, 420)}`) },
    { label: "Skills", entries: skills.map((item) => `${item.name} (${item.id}): ${excerpt(item.description || item.body, 300)}`) },
    { label: "Jobs", entries: jobs.map((item) => `${item.title} (${item.id}; ${item.state}): ${excerpt(item.progress || item.result, 300)}`) },
    { label: "Collaborative runs", entries: teamRuns.map((item) => `${item.goal} (${item.id}; ${item.status}): ${excerpt(item.result, 300)}`) },
    { label: "Library", entries: library.map((item) => `${item.title} (${item.id}; ${item.kind}): ${excerpt(item.preview ?? "", 280)}`) },
    { label: "Agent-to-agent messages", entries: agentMessages.map((item) => `${item.fromName} → ${item.toName} · ${item.kind}: ${excerpt(item.body, 400)}`) },
  ];
  return `${noTerms ? "Workspace overview (most recent records; ask a focused search query for full details):\n\n" : `Workspace search for "${safeText(query)}":\n\n`}${renderSections(sections)}`;
}

const outlineSchema = z.array(z.object({
  id: z.string().max(80),
  title: z.string().trim().min(1).max(200),
  bullets: z.array(z.string().max(800)).max(12),
  notes: z.string().max(4000).optional(),
}).passthrough()).min(1).max(20);

export const workspaceActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create_document"), title: z.string().trim().min(1).max(160), markdown: z.string().max(100_000), prompt: z.string().max(4000).default("") }),
  z.object({ action: z.literal("update_document"), id: z.string(), title: z.string().trim().min(1).max(160).optional(), markdown: z.string().max(100_000).optional() }).refine((value) => value.title !== undefined || value.markdown !== undefined),
  z.object({ action: z.literal("delete_document"), id: z.string() }),
  z.object({ action: z.literal("create_deck"), title: z.string().trim().min(1).max(120), prompt: z.string().max(4000), outline: outlineSchema.optional(), designed: z.unknown().optional() }),
  z.object({ action: z.literal("update_deck"), id: z.string(), title: z.string().trim().min(1).max(120).optional(), outline: outlineSchema.optional(), theme: z.string().max(40).optional() }).refine((value) => value.title !== undefined || value.outline !== undefined || value.theme !== undefined),
  z.object({ action: z.literal("delete_deck"), id: z.string() }),
  z.object({ action: z.literal("create_website"), name: z.string().trim().min(1).max(80), brief: z.string().max(4000) }),
  z.object({ action: z.literal("update_website"), id: z.string(), name: z.string().trim().min(1).max(80).optional(), files: websiteFiles.optional(), seoTitle: z.string().max(120).optional(), seoDescription: z.string().max(300).optional() }).refine((value) => value.name !== undefined || value.files !== undefined || value.seoTitle !== undefined || value.seoDescription !== undefined),
  z.object({ action: z.literal("delete_website"), id: z.string() }),
  z.object({ action: z.literal("rename_conversation"), id: z.string(), title: z.string().trim().min(1).max(120) }),
  z.object({ action: z.literal("delete_conversation"), id: z.string() }),
  z.object({ action: z.literal("save_memory"), content: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal("delete_memory"), id: z.string() }),
  z.object({ action: z.literal("create_project_file"), projectId: z.string(), name: projectFileName, content: z.string().max(100_000) }),
  z.object({ action: z.literal("update_project_file"), id: z.string(), name: projectFileName.optional(), content: z.string().max(100_000).optional() }).refine((value) => value.name !== undefined || value.content !== undefined),
  z.object({ action: z.literal("delete_project_file"), id: z.string() }),
]);

export type WorkspaceAction = z.infer<typeof workspaceActionSchema>;

export function workspaceActionDescription(action: WorkspaceAction) {
  const kind = action.action.replace(/_/g, " ");
  const name = "title" in action ? action.title : "name" in action ? action.name : "prompt" in action ? action.prompt : "brief" in action ? action.brief : "";
  const subject = typeof name === "string" ? ` "${name.slice(0, 100)}"` : "";
  const target = "id" in action ? ` (${action.id})` : "projectId" in action ? ` (project ${action.projectId})` : "";
  const preview = "markdown" in action ? action.markdown : "content" in action ? action.content : "brief" in action ? action.brief : "";
  return `${kind}${subject}${target}${preview ? ` — ${excerpt(preview, 180)}` : ""}`;
}

export async function executeWorkspaceAction(userId: string, agentId: string, action: WorkspaceAction) {
  switch (action.action) {
    case "create_document": {
      const doc = await prisma.document.create({ data: { userId, title: action.title, markdown: action.markdown, prompt: action.prompt } });
      return `Created document "${doc.title}" (${doc.id}).`;
    }
    case "update_document": {
      const owned = await prisma.document.findFirst({ where: { id: action.id, userId } });
      if (!owned) throw new Error("Document not found in your workspace.");
      const updated = await prisma.document.update({ where: { id: owned.id }, data: { title: action.title ?? owned.title, markdown: action.markdown ?? owned.markdown, activityAt: new Date() } });
      return `Updated document "${updated.title}" (${updated.id}).`;
    }
    case "delete_document": {
      const result = await prisma.document.deleteMany({ where: { id: action.id, userId } });
      if (!result.count) throw new Error("Document not found in your workspace.");
      return `Deleted document ${action.id}.`;
    }
    case "create_deck": {
      const fallback = designDeckLocal({ prompt: action.prompt, count: action.outline?.length ?? 9 });
      const designed = action.designed !== undefined
        ? restoreDesignedDeck(action.designed, fallback)
        : action.outline ? restoreDesignedDeck(action.outline, fallback) : fallback;
      const deck = await persistDesignedDeck(userId, action.prompt, { ...designed, title: action.title });
      return `Built slide deck "${deck.title}" (${deck.id}).`;
    }
    case "update_deck": {
      const owned = await prisma.deck.findFirst({ where: { id: action.id, userId } });
      if (!owned) throw new Error("Deck not found in your workspace.");
      const fallback = designDeckLocal({ prompt: owned.prompt, tone: owned.tone, theme: owned.theme, count: owned.count });
      const designed = action.outline
        ? restoreDesignedDeck(action.outline, fallback)
        : restoreDesignedDeck(owned.outlineJson, fallback);
      if (action.title) designed.title = action.title;
      if (action.theme) designed.theme = themeIdFromName(action.theme);
      const updated = await prisma.deck.update({
        where: { id: owned.id },
        data: {
          title: action.title ?? owned.title,
          theme: designed.theme,
          outlineJson: JSON.stringify(designed),
          count: designed.slides.length,
          activityAt: new Date(),
        },
      });
      return `Updated slide deck "${updated.title}" (${updated.id}).`;
    }
    case "delete_deck": {
      const result = await prisma.deck.deleteMany({ where: { id: action.id, userId } });
      if (!result.count) throw new Error("Deck not found in your workspace.");
      return `Deleted slide deck ${action.id}.`;
    }
    case "create_website": {
      const name = action.name || siteName(action.brief);
      const slug = `${slugify(name)}-${uid().slice(0, 4)}`;
      const built = generateSite({ brief: action.brief, answers: { audience: "Customers", goal: "Explain the offer", tone: "Quiet and editorial", pages: "Home, About, Contact" } });
      const site = await prisma.website.create({
        data: {
          userId, name, slug, brief: action.brief, questionsJson: JSON.stringify(questionsFor(action.brief)),
          filesJson: JSON.stringify(built.files), status: "ready", awake: true,
        },
      });
      return `Built website "${site.name}" (${site.id}) at /s/${site.slug}.`;
    }
    case "update_website": {
      const owned = await prisma.website.findFirst({ where: { id: action.id, userId } });
      if (!owned) throw new Error("Website not found in your workspace.");
      let versionsJson = owned.versionsJson;
      if (action.files) {
        const versions = jsonParse<{ id: string; label: string; createdAt: string; files: Record<string, string> }[]>(owned.versionsJson, []);
        versions.unshift({ id: uid(), label: "Before agent edit", createdAt: new Date().toISOString(), files: jsonParse(owned.filesJson, {}) });
        versionsJson = JSON.stringify(versions.slice(0, 20));
      }
      const site = await prisma.website.update({
        where: { id: owned.id },
        data: {
          name: action.name ?? owned.name,
          filesJson: action.files ? JSON.stringify(action.files) : owned.filesJson,
          versionsJson,
          seoTitle: action.seoTitle ?? owned.seoTitle,
          seoDescription: action.seoDescription ?? owned.seoDescription,
          activityAt: new Date(),
        },
      });
      return `Updated website "${site.name}" (${site.id}).`;
    }
    case "delete_website": {
      const deleted = await prisma.$transaction(async (tx) => {
        const result = await tx.website.deleteMany({ where: { id: action.id, userId } });
        if (!result.count) return 0;
        await tx.libraryItem.deleteMany({ where: { userId, refId: action.id } });
        return result.count;
      });
      if (!deleted) throw new Error("Website not found in your workspace.");
      return `Deleted website ${action.id}.`;
    }
    case "rename_conversation": {
      const result = await prisma.conversation.updateMany({ where: { id: action.id, userId }, data: { title: action.title } });
      if (!result.count) throw new Error("Conversation not found in your workspace.");
      return `Renamed conversation ${action.id} to "${action.title}".`;
    }
    case "delete_conversation": {
      await ensureSearch();
      const indexedChats = await prisma.searchDoc.findMany({ where: { userId, kind: "chat", refId: action.id }, select: { id: true } });
      const deleted = await prisma.$transaction(async (tx) => {
        const result = await tx.conversation.deleteMany({ where: { id: action.id, userId } });
        if (!result.count) return 0;
        await tx.searchDoc.deleteMany({ where: { userId, kind: "chat", refId: action.id } });
        for (const document of indexedChats) await tx.$executeRawUnsafe("DELETE FROM search_fts WHERE docId = ?", document.id);
        return result.count;
      });
      if (!deleted) throw new Error("Conversation not found in your workspace.");
      return `Deleted conversation ${action.id}.`;
    }
    case "save_memory": {
      const memory = await prisma.memory.create({ data: { agentId, content: action.content } });
      return `Saved memory ${memory.id}.`;
    }
    case "delete_memory": {
      const result = await prisma.memory.deleteMany({ where: { id: action.id, agent: { userId } } });
      if (!result.count) throw new Error("Memory not found in your workspace.");
      return `Deleted memory ${action.id}.`;
    }
    case "create_project_file": {
      const project = await prisma.project.findFirst({ where: { id: action.projectId, userId }, select: { id: true } });
      if (!project) throw new Error("Project not found in your workspace.");
      const file = await prisma.$transaction(async (tx) => {
        const created = await tx.projectFile.create({ data: { projectId: project.id, name: action.name, content: action.content } });
        await tx.project.update({ where: { id: project.id }, data: { activityAt: new Date() } });
        return created;
      });
      return `Created project file "${file.name}" (${file.id}).`;
    }
    case "update_project_file": {
      const file = await prisma.projectFile.findFirst({ where: { id: action.id, project: { userId } } });
      if (!file) throw new Error("Project file not found in your workspace.");
      if (SECRET_FILE.test(file.name)) throw new Error("Secret and credential files are not available to agents.");
      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.projectFile.update({ where: { id: file.id }, data: { name: action.name ?? file.name, content: action.content ?? file.content } });
        await tx.project.update({ where: { id: file.projectId }, data: { activityAt: new Date() } });
        return result;
      });
      return `Updated project file "${updated.name}" (${updated.id}).`;
    }
    case "delete_project_file": {
      const file = await prisma.projectFile.findFirst({ where: { id: action.id, project: { userId } }, select: { id: true, name: true, projectId: true } });
      if (!file) throw new Error("Project file not found in your workspace.");
      if (SECRET_FILE.test(file.name)) throw new Error("Secret and credential files are not available to agents.");
      await prisma.$transaction(async (tx) => {
        await tx.projectFile.delete({ where: { id: file.id } });
        await tx.project.update({ where: { id: file.projectId }, data: { activityAt: new Date() } });
      });
      return `Deleted project file ${action.id}.`;
    }
  }
}
