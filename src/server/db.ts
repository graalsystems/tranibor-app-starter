// SPDX-License-Identifier: Apache-2.0
/** SQLite through Node's built-in `node:sqlite`: no native module to build, one file on a volume. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { MIGRATIONS, type Migration } from "./migrations.js";

export type Database = DatabaseSync;

/** Opens `<dataDir>/app.db` (or an in-memory base for `:memory:`). */
export function openDatabase(dataDir: string): Database {
  if (dataDir === ":memory:") return configure(new DatabaseSync(":memory:"));
  mkdirSync(dataDir, { recursive: true });
  return configure(new DatabaseSync(join(dataDir, "app.db")));
}

function configure(db: Database): Database {
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  return db;
}

/** Applies the migrations not applied yet, each in its transaction; returns the ids it applied. */
export function migrate(db: Database, migrations: readonly Migration[] = MIGRATIONS): string[] {
  db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))",
  );
  const done = new Set(
    db
      .prepare("SELECT id FROM schema_migrations")
      .all()
      .map((row) => String(row.id)),
  );
  const applied: string[] = [];
  for (const migration of migrations) {
    if (done.has(migration.id)) continue;
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (id) VALUES (?)").run(migration.id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    applied.push(migration.id);
  }
  return applied;
}

/** Whether the base answers: the readiness probe. */
export function ready(db: Database): boolean {
  try {
    return db.prepare("SELECT 1 AS ok").get()?.ok === 1;
  } catch {
    return false;
  }
}
