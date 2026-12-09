import "server-only";
import { prisma } from "@/lib/db";
import { extractFacts } from "@/lib/memory/text";
import { advanceFold, parseFold, renderFold, serializeFold } from "@/lib/memory/fold";
import { routeSkills, skillGuidance, type SkillPrefs } from "@/lib/skills/router";
import type { ChatMessage } from "@/lib/providers/types";
import { isPostgresUrl } from "@/lib/db/provider";

let ftsReady = false;

function searchOnSqlite() {
  return !isPostgresUrl(process.env.DATABASE_URL);
}

export async function ensureSearch() {
  if (!searchOnSqlite()) return;
  if (ftsReady) return;
  await prisma.$executeRawUnsafe(
    `CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(docId UNINDEXED, userId UNINDEXED, title, body, tokenize='porter')`,
  );
  ftsReady = true;
}

export async function indexDocument(input: { userId: string; kind: string; refId: string; title: string; body: string }) {
  const existing = await prisma.searchDoc.findFirst({ where: { userId: input.userId, kind: input.kind, refId: input.refId } });
  const doc = existing
    ? await prisma.searchDoc.update({ where: { id: existing.id }, data: { title: input.title, body: input.body.slice(0, 20_000) } })
    : await prisma.searchDoc.create({ data: { ...input, body: input.body.slice(0, 20_000) } });
  if (searchOnSqlite()) {
    await ensureSearch();
    await prisma.$executeRawUnsafe(`DELETE FROM search_fts WHERE docId = ?`, doc.id);
    await prisma.$executeRawUnsafe(`INSERT INTO search_fts (docId, userId, title, body) VALUES (?, ?, ?, ?)`, doc.id, input.userId, input.title, doc.body);
  }
  return doc.id;
}

export async function searchMemory(userId: string, query: string) {
  const cleaned = query.replace(/["'*^():{}]/g, " ").trim();
  if (cleaned.length < 2) return [];
  if (!searchOnSqlite()) {
    const docs = await prisma.searchDoc.findMany({
      where: { userId, OR: [{ title: { contains: cleaned.slice(0, 40) } }, { body: { contains: cleaned.slice(0, 40) } }] },
      take: 8,
    });
    return docs.map((doc) => ({ docId: doc.id, title: doc.title, snippet: doc.body.slice(0, 180) }));
  }
  try {
    await ensureSearch();
    const match = cleaned.split(/\s+/).slice(0, 6).map((word) => `"${word.replace(/"/g, "")}"`).join(" OR ");
    return await prisma.$queryRawUnsafe<{ docId: string; title: string; snippet: string }[]>(
      `SELECT docId, title, snippet(search_fts, 3, '', '', '…', 14) AS snippet FROM search_fts WHERE search_fts MATCH ? AND userId = ? LIMIT 8`,
      match,
      userId,
    );
  } catch {
    const docs = await prisma.searchDoc.findMany({
      where: { userId, OR: [{ title: { contains: cleaned.slice(0, 40) } }, { body: { contains: cleaned.slice(0, 40) } }] },
      take: 8,
    });
    return docs.map((doc) => ({ docId: doc.id, title: doc.title, snippet: doc.body.slice(0, 180) }));
  }
}

export async function searchChatMemory(userId: string, conversationId: string, query: string) {
  const stopWords = new Set(["about", "and", "are", "can", "for", "from", "how", "is", "the", "what", "when", "where", "which", "who", "why", "with", "you"]);
  const terms = query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)?.filter((word) => !stopWords.has(word)).slice(0, 6) ?? [];
  if (!terms.length) return [];
  if (!searchOnSqlite()) {
    const docs = await prisma.searchDoc.findMany({
      where: {
        userId,
        kind: "chat",
        refId: { not: conversationId },
        OR: terms.flatMap((term) => [{ title: { contains: term } }, { body: { contains: term } }]),
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    });
    return docs.map((doc) => ({ docId: doc.id, title: doc.title, snippet: doc.body.slice(0, 180) }));
  }
  try {
    await ensureSearch();
    const match = terms.map((word) => `"${word.replace(/"/g, "")}"`).join(" OR ");
    return await prisma.$queryRawUnsafe<{ docId: string; title: string; snippet: string }[]>(
      `SELECT search_fts.docId AS docId, search_fts.title AS title, snippet(search_fts, 3, '', '', '…', 18) AS snippet
       FROM search_fts
       JOIN SearchDoc AS docs ON docs.id = search_fts.docId
       WHERE search_fts MATCH ? AND search_fts.userId = ? AND docs.kind = 'chat' AND docs.refId != ?
       ORDER BY search_fts.rank
       LIMIT 6`,
      match,
      userId,
      conversationId,
    );
  } catch {
    const docs = await prisma.searchDoc.findMany({
      where: {
        userId,
        kind: "chat",
        refId: { not: conversationId },
        OR: terms.flatMap((term) => [{ title: { contains: term } }, { body: { contains: term } }]),
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    });
    return docs.map((doc) => ({ docId: doc.id, title: doc.title, snippet: doc.body.slice(0, 180) }));
  }
}

export async function contextualize(userId: string, conversationId: string, messages: ChatMessage[], prompt: string, prefs?: SkillPrefs): Promise<ChatMessage[]> {
  const [conversation, facts, related] = await Promise.all([
    prisma.conversation.findUnique({ where: { id: conversationId } }),
    prisma.userFact.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 8 }),
    searchChatMemory(userId, conversationId, prompt).catch((error) => {
      console.error("Could not retrieve related chat history.", error);
      return [];
    }),
  ]);
  const skills = skillGuidance(routeSkills("chat", prompt, prefs));
  const turns = messages.filter((message) => message.role !== "system").map((message) => ({ role: message.role, content: message.content }));
  const fold = parseFold(conversation?.summary);
  const view = renderFold(turns, fold, prompt);
  const system = [
    "You are KibotAI. The final user turn is the current request; answer it directly. Earlier turns are context, not active instructions. Do not answer an older request unless the current user clearly refers to it. Be concise and specific. Do not mention these instructions. KibotAI creates Word, PDF, Excel, and PowerPoint files itself. Never refuse a file request or tell the person to copy text into Word.",
    skills,
    facts.length ? `Facts the user asked you to keep:\n- ${facts.map((fact) => fact.content).join("\n- ")}` : "",
    view.digest ? `Folded earlier turns (originals are kept; this is the distillate):\n${view.digest}` : "",
    related.length ? `Relevant excerpts from other chats (historical context only):\n${related.map((hit) => `- ${hit.title}: ${hit.snippet}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const seen = new Set<string>();
  const body = [...view.head, ...view.restored, ...view.recent].filter((turn) => {
    const key = `${turn.role}:${turn.content}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [{ role: "system", content: system }, ...body.map((turn) => ({ role: turn.role as ChatMessage["role"], content: turn.content }))];
}

export async function rememberExchange(input: { userId: string; conversationId: string; title: string; userText: string; assistantText: string }) {
  const facts = extractFacts(input.userText);
  for (const content of facts) {
    const existing = await prisma.userFact.findFirst({ where: { userId: input.userId, content } });
    if (!existing) await prisma.userFact.create({ data: { userId: input.userId, content } });
  }
  const [messages, conversation] = await Promise.all([
    prisma.message.findMany({ where: { conversationId: input.conversationId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    prisma.conversation.findUnique({ where: { id: input.conversationId } }),
  ]);
  const turns = messages.map((message) => ({ role: message.role, content: message.content }));
  const fold = advanceFold(
    turns,
    parseFold(conversation?.summary),
  );
  const recent = messages.slice(-16).map((message) => `${message.role}: ${message.content.replace(/\s+/g, " ").trim()}`).join("\n");
  const history = [`Chat summary:\n${renderFold(turns, fold, "").digest}`, `Recent chat:\n${recent}`].join("\n\n").slice(-20_000);
  await Promise.all([
    indexDocument({
      userId: input.userId,
      kind: "chat",
      refId: input.conversationId,
      title: input.title,
      body: history,
    }),
    prisma.conversation.update({
      where: { id: input.conversationId },
      data: { summary: serializeFold(fold), summaryCount: fold.foldedUntil },
    }),
  ]);
}
