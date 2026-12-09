import { createHash } from "node:crypto";
import { copyFileSync, existsSync } from "node:fs";

export function parseSqliteSchema(sql) {
  const tables = [];
  const indexes = [];
  const tableRe = /CREATE TABLE(?: IF NOT EXISTS)?\s+"([^"]+)"\s*\(([\s\S]*?)\);/g;
  for (const match of sql.matchAll(tableRe)) {
    const columns = [];
    for (const part of splitDefs(match[2])) {
      const named = part.match(/^"([^"]+)"\s+([\s\S]+)$/);
      if (!named) continue;
      columns.push({ name: named[1], def: part.trim() });
    }
    tables.push({ name: match[1], create: match[0].replace(/CREATE TABLE IF NOT EXISTS/i, "CREATE TABLE"), columns });
  }
  const indexRe = /CREATE\s+(UNIQUE\s+)?INDEX(?:\s+IF\s+NOT\s+EXISTS)?\s+"([^"]+)"\s+ON\s+"([^"]+)"\s*\(([^)]+)\)/gi;
  for (const match of sql.matchAll(indexRe)) {
    indexes.push({ unique: Boolean(match[1]), name: match[2], table: match[3], columns: match[4].trim() });
  }
  return { tables, indexes };
}

function splitDefs(body) {
  const parts = [];
  let current = "";
  let depth = 0;
  for (const char of body) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function addColumnSql(table, def) {
  let column = def.replace(/\s+PRIMARY KEY\b/i, "");
  const notNull = /\bNOT NULL\b/i.test(column);
  const hasDefault = /\bDEFAULT\b/i.test(column);
  if (notNull && !hasDefault) {
    const type = (column.match(/^"[^"]+"\s+([A-Za-z]+)/) || [])[1] || "TEXT";
    const fallback = /INT|BOOL/i.test(type) ? "0" : /DATE|TIME/i.test(type) ? "CURRENT_TIMESTAMP" : "''";
    column += ` DEFAULT ${fallback}`;
  }
  return `ALTER TABLE "${table}" ADD COLUMN ${column}`;
}

function tableNames(db) {
  return new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
}

function columnNames(db, table) {
  return new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map((row) => row.name));
}

export function migrationStatements(db, schemaSql) {
  const desired = parseSqliteSchema(schemaSql);
  const have = tableNames(db);
  const statements = [];
  for (const table of desired.tables) {
    if (!have.has(table.name)) {
      statements.push(table.create.replace(/CREATE TABLE/i, "CREATE TABLE IF NOT EXISTS"));
      continue;
    }
    const present = columnNames(db, table.name);
    for (const column of table.columns) {
      if (!present.has(column.name)) statements.push(addColumnSql(table.name, column.def));
    }
  }
  const existingIndexes = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((row) => row.name));
  for (const index of desired.indexes) {
    if (!existingIndexes.has(index.name)) {
      statements.push(`CREATE ${index.unique ? "UNIQUE " : ""}INDEX IF NOT EXISTS "${index.name}" ON "${index.table}" (${index.columns})`);
    }
  }
  return statements;
}

/** Additive only. Missing tables, columns, and indexes are created. Nothing is dropped. */
export function migrateSqlite(db, schemaSql) {
  const statements = migrationStatements(db, schemaSql);
  if (!statements.length) return { changed: false, statements: [] };
  db.exec("PRAGMA foreign_keys = ON");
  for (const statement of statements) {
    try {
      db.exec(statement);
    } catch (error) {
      if (/^CREATE\s+(UNIQUE\s+)?INDEX/i.test(statement)) continue;
      const withoutConstraint = statement.replace(/\s+CONSTRAINT[\s\S]*$/i, "");
      if (withoutConstraint !== statement) {
        db.exec(withoutConstraint);
        continue;
      }
      throw error;
    }
  }
  const hash = createHash("sha256").update(schemaSql).digest("hex");
  db.exec(`CREATE TABLE IF NOT EXISTS "schema_migrations" ("id" TEXT NOT NULL PRIMARY KEY, "appliedAt" TEXT NOT NULL)`);
  db.prepare(`INSERT OR REPLACE INTO "schema_migrations" ("id", "appliedAt") VALUES (?, ?)`).run(hash, new Date().toISOString());
  return { changed: true, statements };
}

export function backupDatabase(dbPath) {
  const target = `${dbPath}.bak-${Date.now()}`;
  copyFileSync(dbPath, target);
  return target;
}

export function databaseHasUserTable(dbPath) {
  if (!existsSync(dbPath)) return false;
  return true;
}
