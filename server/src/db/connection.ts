import fs from "node:fs";
import path from "node:path";

/**
 * node:sqlite es nativo desde Node 22 (sin dependencias de compilación como
 * better-sqlite3). Si corre en una versión de Node sin soporte, se avisa con
 * un mensaje claro en lugar de un stack trace confuso.
 */
let DatabaseSyncCtor: typeof import("node:sqlite").DatabaseSync;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  DatabaseSyncCtor = require("node:sqlite").DatabaseSync;
} catch {
  throw new Error(
    "Este proyecto usa el módulo nativo 'node:sqlite' para guardar el historial de partidos. " +
      "Necesitás Node.js >= 22.5. Actualizá tu versión de Node (node -v) para continuar."
  );
}

const DB_PATH = process.env.HISTORICAL_DB_PATH || path.join(__dirname, "..", "..", "data", "predigol.sqlite");

let db: InstanceType<typeof DatabaseSyncCtor> | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS matches (
  fixture_id INTEGER PRIMARY KEY,
  league_slug TEXT NOT NULL,
  season INTEGER NOT NULL,
  date TEXT NOT NULL,
  home_team_id INTEGER NOT NULL,
  home_team_name TEXT NOT NULL,
  away_team_id INTEGER NOT NULL,
  away_team_name TEXT NOT NULL,
  home_goals INTEGER NOT NULL,
  away_goals INTEGER NOT NULL,
  status TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_matches_league ON matches(league_slug);
CREATE INDEX IF NOT EXISTS idx_matches_league_home ON matches(league_slug, home_team_id);
CREATE INDEX IF NOT EXISTS idx_matches_league_away ON matches(league_slug, away_team_id);

CREATE TABLE IF NOT EXISTS ingestion_meta (
  league_slug TEXT NOT NULL,
  season INTEGER NOT NULL,
  matches_count INTEGER NOT NULL,
  ingested_at TEXT NOT NULL,
  PRIMARY KEY (league_slug, season)
);
`;

export function getDb(): InstanceType<typeof DatabaseSyncCtor> {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSyncCtor(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  return db;
}

/** Usado por los tests para trabajar con una base en memoria aislada. */
export function openInMemoryDb(): InstanceType<typeof DatabaseSyncCtor> {
  const memDb = new DatabaseSyncCtor(":memory:");
  memDb.exec(SCHEMA);
  return memDb;
}
