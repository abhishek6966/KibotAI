import { createRequire } from "node:module";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { backupDatabase, migrateSqlite, migrationStatements } from "./migrate-sqlite.mjs";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite");

const DEMO_HASH = "$2b$10$EIgXyu6djCXmOx0nI5/HjOtddWQBwZ.qqeF6uJjQVoeJZXB2yC2WK";

export function ensureDatabase(dbPath, schemaSql) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const existed = existsSync(dbPath);
  let backup = "";
  if (existed) {
    const probe = new DatabaseSync(dbPath);
    const pending = migrationStatements(probe, schemaSql);
    const hasUser = probe.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'User'").get();
    probe.close();
    if (hasUser && pending.length) backup = backupDatabase(dbPath);
  }
  const db = new DatabaseSync(dbPath);
  try {
    migrateSqlite(db, schemaSql);
    const owner = db.prepare("SELECT id FROM User LIMIT 1").get();
    if (!owner) {
      db.prepare(
        "INSERT INTO User (id, email, name, passwordHash, plan, allowance, onboarded) VALUES (?, ?, ?, ?, 'Free', 500000, 1)",
      ).run("desktop-owner", "maya@kibotai.app", "Maya Ellison", DEMO_HASH);
    }
  } finally {
    db.close();
  }
  return { dbPath, backup };
}

export function databasePath(dir) {
  return path.join(dir, "kibotai.db");
}

export function demoEmail(dbPath) {
  const db = new DatabaseSync(dbPath);
  const row = db.prepare("SELECT email FROM User ORDER BY createdAt ASC LIMIT 1").get();
  db.close();
  return row?.email || "";
}

export function schemaReady(file) {
  return existsSync(file);
}
