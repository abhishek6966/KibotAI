import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { jsonParse } from "@/lib/utils";
import { mediaBackend } from "@/lib/runtime/hosted";
import { parseModelRef } from "@/lib/providers/classify";
import { rankModels } from "@/lib/providers/assign";
import { chatUseCase, classifyIntent, selectChatModels } from "@/lib/providers/router";
import type { Capability, ClassifiedModel, ProviderId, UseCase } from "@/lib/providers/types";
import { USE_CASES } from "@/lib/providers/types";

export function toModel(row: {
  provider: string;
  modelId: string;
  displayName: string;
  capabilities: string;
  speed: string;
  cost: string;
  context: number | null;
}): ClassifiedModel {
  return {
    provider: row.provider as ProviderId,
    modelId: row.modelId,
    displayName: row.displayName,
    capabilities: jsonParse<Capability[]>(row.capabilities, []),
    speed: row.speed as ClassifiedModel["speed"],
    cost: row.cost as ClassifiedModel["cost"],
    context: row.context ?? undefined,
  };
}

export async function loadModels(userId: string) {
  const rows = await prisma.cachedModel.findMany({ where: { userId }, orderBy: { displayName: "asc" } });
  return rows.map(toModel);
}

export async function loadKeys(userId: string) {
  const rows = await prisma.apiKey.findMany({ where: { userId, status: "active" } });
  const map = new Map<string, string>();
  for (const row of rows) map.set(row.provider, decryptSecret(row.ciphertext));
  return map;
}

export async function loadAssignments(userId: string) {
  const rows = await prisma.modelAssignment.findMany({ where: { userId } });
  return Object.fromEntries(rows.map((row) => [row.useCase, { modelRef: row.modelRef, locked: row.locked }])) as Record<
    string,
    { modelRef: string; locked: boolean }
  >;
}

export async function tokensUsed(userId: string) {
  const sum = await prisma.usageEvent.aggregate({
    where: { userId },
    _sum: { promptTokens: true, completionTokens: true },
  });
  return (sum._sum.promptTokens ?? 0) + (sum._sum.completionTokens ?? 0);
}

export async function recordUsage(input: {
  userId: string;
  provider: string;
  modelId: string;
  useCase: string;
  promptTokens: number;
  completionTokens: number;
}) {
  if (!input.promptTokens && !input.completionTokens) return;
  await prisma.usageEvent.create({ data: input });
}

export async function chooseModel(user: User, prompt: string, requested?: string | null, activeProviders?: ReadonlySet<string>) {
  const models = await loadModels(user.id);
  const assignments = await loadAssignments(user.id);
  const useCase = requested && requested !== "auto" ? chatUseCase(prompt) : chatUseCase(prompt);
  const intent = classifyIntent(prompt);
  const preferred = requested && requested !== "auto" ? requested : assignments[useCase]?.modelRef ?? assignments[intent]?.modelRef ?? null;
  return { ...selectChatModels(models, prompt, requested, preferred, activeProviders), models };
}

export function publicUser(user: User, used: number) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    plan: user.plan,
    allowance: user.allowance,
    usedTokens: used,
    onboarded: user.onboarded,
  };
}

export async function historyFor(userId: string) {
  const [conversations, library, websites, decks, documents, agents] = await Promise.all([
    prisma.conversation.findMany({ where: { userId }, orderBy: { activityAt: "desc" }, take: 40 }),
    prisma.libraryItem.findMany({ where: { userId }, orderBy: { activityAt: "desc" }, take: 20 }),
    prisma.website.findMany({ where: { userId }, orderBy: { activityAt: "desc" }, take: 12 }),
    prisma.deck.findMany({ where: { userId }, orderBy: { activityAt: "desc" }, take: 12 }),
    prisma.document.findMany({ where: { userId }, orderBy: { activityAt: "desc" }, take: 12 }),
    prisma.agent.findMany({ where: { userId } }),
  ]);
  const agentMap = new Map(agents.map((agent) => [agent.id, agent]));
  const entries = [
    ...conversations.map((item) => ({
      id: item.id,
      kind: item.agentId ? "agent" : item.kind,
      title: item.title,
      href: item.kind === "compare" || item.kind === "debate" ? `/compare/${item.id}` : item.agentId ? `/agents/${item.agentId}?c=${item.id}` : `/chat/${item.id}`,
      activityAt: item.activityAt.toISOString(),
      mascot: item.agentId ? jsonParse(agentMap.get(item.agentId)?.mascot ?? "null", null) : null,
      isConversation: true,
    })),
    ...library.map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      href: item.href,
      activityAt: item.activityAt.toISOString(),
      mascot: null,
    })),
    ...websites.map((item) => ({
      id: item.id,
      kind: "website",
      title: item.name,
      href: `/websites/${item.id}`,
      activityAt: item.activityAt.toISOString(),
      mascot: null,
    })),
    ...decks.map((item) => ({
      id: item.id,
      kind: "slides",
      title: item.title,
      href: `/slides/${item.id}`,
      activityAt: item.activityAt.toISOString(),
      mascot: null,
    })),
    ...documents.map((item) => ({
      id: item.id,
      kind: "document",
      title: item.title,
      href: `/documents/${item.id}`,
      activityAt: item.activityAt.toISOString(),
      mascot: null,
    })),
  ];
  const seen = new Set<string>();
  return entries
    .filter((entry) => {
      const key = entry.href;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => +new Date(b.activityAt) - +new Date(a.activityAt))
    .slice(0, 48);
}

const mediaRoot = () => {
  const cwd = process.cwd();
  const appRoot = path.basename(cwd) === "standalone" && path.basename(path.dirname(cwd)) === ".next"
    ? path.dirname(path.dirname(cwd))
    : cwd;
  return path.join(appRoot, "data", "media");
};

export async function saveMedia(userId: string, id: string, ext: string, bytes: Buffer) {
  if (mediaBackend() !== "disk") {
    const durable = await import("@/lib/server/media-store");
    return durable.saveMedia(userId, id, ext, bytes);
  }
  const dir = path.join(mediaRoot(), userId);
  await mkdir(dir, { recursive: true });
  const relative = path.join(userId, `${id}${ext}`);
  await writeFile(path.join(mediaRoot(), relative), bytes);
  return relative.replaceAll("\\", "/");
}

export async function readMedia(relative: string) {
  if (relative.startsWith("db:") || relative.startsWith("s3:")) {
    const durable = await import("@/lib/server/media-store");
    return durable.readMedia(relative);
  }
  return readFile(mediaFilePath(relative));
}

export function mediaFilePath(relative: string) {
  const root = path.resolve(mediaRoot());
  const full = path.resolve(root, relative);
  if (!full.startsWith(`${root}${path.sep}`)) throw new Error("Invalid media path.");
  return full;
}

export async function removeMedia(relative: string) {
  const root = path.resolve(mediaRoot());
  const full = path.resolve(root, relative);
  if (!full.startsWith(`${root}${path.sep}`)) throw new Error("Invalid media path.");
  await rm(full, { force: true });
}

export function extForMime(mime: string) {
  if (mime.includes("png")) return ".png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return ".jpg";
  if (mime.includes("webp")) return ".webp";
  if (mime.includes("gif")) return ".gif";
  if (mime.includes("mp4")) return ".mp4";
  if (mime.includes("webm")) return ".webm";
  return ".bin";
}

export async function modelByRef(userId: string, ref: string) {
  const parsed = parseModelRef(ref);
  if (!parsed) return null;
  const models = await loadModels(userId);
  return models.find((model) => model.provider === parsed.provider && model.modelId === parsed.modelId) ?? null;
}

export function hasCapability(models: ClassifiedModel[], capability: Capability) {
  return models.some((model) => model.capabilities.includes(capability));
}

export async function refreshAssignments(userId: string, models: ClassifiedModel[]) {
  const { assignUseCases } = await import("@/lib/providers/assign");
  const suggested = assignUseCases(models);
  for (const useCase of USE_CASES) {
    const ref = suggested[useCase];
    if (!ref) continue;
    const existing = await prisma.modelAssignment.findUnique({ where: { userId_useCase: { userId, useCase } } });
    if (existing?.locked) continue;
    await prisma.modelAssignment.upsert({
      where: { userId_useCase: { userId, useCase } },
      update: { modelRef: ref },
      create: { userId, useCase, modelRef: ref, locked: false },
    });
  }
}

export function ranked(models: ClassifiedModel[], useCase: UseCase) {
  return rankModels(models, useCase);
}
