import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ensureDatabase } from "../desktop/electron/prepare-data.mjs";
import { failSteps, instantTurn } from "@/lib/assistant/cards";
import { explainSendFailure } from "@/lib/agents/send-error";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite");
const homes: string[] = [];
const currentSchema = readFileSync(path.join(process.cwd(), "desktop/electron/schema.sql"), "utf8");

afterEach(() => {
  for (const dir of homes.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("desktop database upgrades", () => {
  for (const commit of ["6cd7124", "ce38bab", "e7c7da1", "86ec7f2"]) {
    it(`opens chats and saves a reply after the ${commit} schema`, async () => {
      const dir = mkdtempSync(path.join(os.tmpdir(), "kibotai-upgrade-"));
      homes.push(dir);
      const dbPath = path.join(dir, "kibotai.db");
      const old = execSync(`git show ${commit}:desktop/electron/schema.sql`, { cwd: process.cwd(), encoding: "utf8" });
      const db = new DatabaseSync(dbPath);
      db.exec(old);
      db.exec("INSERT INTO User (id, email, name, passwordHash, plan, allowance, onboarded) VALUES ('owner-1', 'owner@example.com', 'Owner', 'hash', 'Free', 500000, 1)");
      db.exec("INSERT INTO Conversation (id, userId, title, updatedAt) VALUES ('chat-1', 'owner-1', 'Harbor', datetime('now'))");
      db.exec("INSERT INTO Message (id, conversationId, role, content) VALUES ('msg-1', 'chat-1', 'user', 'Keep this')");
      db.close();
      const migrated = ensureDatabase(dbPath, currentSchema);
      expect(migrated.backup).toMatch(/\.bak-/);
      const prisma = new PrismaClient({ datasources: { db: { url: `file:${dbPath}` } } });
      try {
        const opened = await prisma.conversation.findFirst({ where: { id: "chat-1" }, include: { messages: true } });
        expect(opened?.title).toBe("Harbor");
        expect(opened?.messages[0]?.content).toBe("Keep this");
        const reply = await prisma.message.create({
          data: { conversationId: "chat-1", role: "user", content: "After upgrade", quote: "a line", replyToId: "msg-1" },
        });
        expect(reply.quote).toBe("a line");
        expect(reply.replyToId).toBe("msg-1");
        const agent = await prisma.agent.create({ data: { userId: "owner-1", name: "Ada", instructions: "Help", mascot: "{}" } });
        expect(agent.name).toBe("Ada");
        expect((await prisma.user.findUnique({ where: { id: "owner-1" } }))?.email).toBe("owner@example.com");
      } finally {
        await prisma.$disconnect();
      }
    });
  }

  it("does not back up a database that is already current", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "kibotai-upgrade-"));
    homes.push(dir);
    const dbPath = path.join(dir, "kibotai.db");
    ensureDatabase(dbPath, currentSchema);
    const again = ensureDatabase(dbPath, currentSchema);
    expect(again.backup).toBe("");
  });
});

describe("agent failure copy", () => {
  it("ends the checklist on an error and names a missing key without a second acknowledgement", () => {
    const cards = failSteps(instantTurn("Hello Ada"));
    const steps = cards.find((card) => card.kind === "steps");
    expect(steps && steps.kind === "steps" ? steps.items.find((item) => item.label === "Plan")?.state : "").toBe("error");
    expect(cards.filter((card) => card.kind === "ack")).toHaveLength(1);
    const missing = explainSendFailure(0, { error: "No API key set for google — open Settings" });
    expect(missing.detail).toBe("No API key set for google — open Settings");
    const column = explainSendFailure(500, { error: "The column main.Message.replyToId does not exist in the current database." });
    expect(column.title).toBe("The message could not be saved");
    expect(column.detail).toMatch(/Restart KibotAI/);
    expect(column.detail).not.toMatch(/replyToId/);
  });
});
