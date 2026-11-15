import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const DEMO_HASH = "$2b$10$EIgXyu6djCXmOx0nI5/HjOtddWQBwZ.qqeF6uJjQVoeJZXB2yC2WK";

export function ensureDatabase(dbPath, schemaSql) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath);
  const existing = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'User'").get();
  if (!existing) {
    db.exec(schemaSql);
    db.prepare(
      "INSERT INTO User (id, email, name, passwordHash, plan, allowance, onboarded) VALUES (?, ?, ?, ?, 'Free', 500000, 1)",
    ).run("desktop-demo", "maya@kibotai.app", "Maya Ellison", DEMO_HASH);
  }
  db.close();
  return dbPath;
}

export function databasePath(dir) {
  return path.join(dir, "kibotai.db");
}

export function demoEmail(dbPath) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath);
  const row = db.prepare("SELECT email FROM User").get();
  db.close();
  return row?.email || "";
}

export function schemaReady(file) {
  return existsSync(file);
}
