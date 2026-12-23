import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isDateKey } from "./dates";
import { isKnownTask, requireDayPlan } from "./plans";
import type { AppState, CheckMap } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "housekeeping.db");

let db: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS checks (
      date TEXT NOT NULL,
      task_id TEXT NOT NULL,
      checked INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (date, task_id)
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  return db;
}

function touchUpdatedAt(database: DatabaseSync): string {
  const updatedAt = new Date().toISOString();
  database
    .prepare(
      `INSERT INTO meta (key, value) VALUES ('updated_at', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(updatedAt);
  return updatedAt;
}

export function readState(): AppState {
  const database = getDb();
  const rows = database
    .prepare("SELECT date, task_id, checked FROM checks")
    .all() as Array<{ date: string; task_id: string; checked: number }>;

  const checks: CheckMap = {};
  for (const row of rows) {
    if (!checks[row.date]) checks[row.date] = {};
    checks[row.date][row.task_id] = Boolean(row.checked);
  }

  const meta = database
    .prepare("SELECT value FROM meta WHERE key = 'updated_at'")
    .get() as { value: string } | undefined;

  return { checks, updatedAt: meta?.value ?? null };
}

export function setTaskCheck(dateKey: string, taskId: string, checked: boolean): AppState {
  if (!isDateKey(dateKey) || !isKnownTask(dateKey, taskId)) {
    throw new Error("Unknown task");
  }

  const database = getDb();
  const updatedAt = new Date().toISOString();
  database
    .prepare(
      `INSERT INTO checks (date, task_id, checked, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(date, task_id) DO UPDATE SET
         checked = excluded.checked,
         updated_at = excluded.updated_at`,
    )
    .run(dateKey, taskId, checked ? 1 : 0, updatedAt);
  touchUpdatedAt(database);
  return readState();
}

export function setDayChecks(dateKey: string, checked: boolean): AppState {
  if (!isDateKey(dateKey)) {
    throw new Error("Invalid date");
  }
  const plan = requireDayPlan(dateKey);
  const database = getDb();
  const updatedAt = new Date().toISOString();
  const statement = database.prepare(
    `INSERT INTO checks (date, task_id, checked, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(date, task_id) DO UPDATE SET
       checked = excluded.checked,
       updated_at = excluded.updated_at`,
  );

  for (const task of plan.tasks) {
    statement.run(dateKey, task.id, checked ? 1 : 0, updatedAt);
  }
  touchUpdatedAt(database);
  return readState();
}
