import { Pool, types } from "pg";

/** Lo mínimo que usa el Prode; permite probarlo con una base en memoria. */
export interface Database {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

// Los ids de partido entran en un number de JavaScript.
types.setTypeParser(types.builtins.INT8, Number);

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS players (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    token_hash text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS groups (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    leagues text[] NOT NULL,
    owner_id bigint NOT NULL REFERENCES players(id),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS members (
    group_id bigint NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    player_id bigint NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    joined_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, player_id)
  )`,
  `CREATE INDEX IF NOT EXISTS members_player ON members (player_id)`,
  // Copia de los partidos: la tabla de posiciones no depende de que la fuente siga publicándolos.
  `CREATE TABLE IF NOT EXISTS matches (
    id bigint PRIMARY KEY,
    league text NOT NULL,
    kickoff timestamptz NOT NULL,
    time_tbd boolean NOT NULL DEFAULT false,
    home text NOT NULL,
    away text NOT NULL,
    home_goals int,
    away_goals int,
    model_home int,
    model_away int
  )`,
  `CREATE INDEX IF NOT EXISTS matches_league_kickoff ON matches (league, kickoff)`,
  `CREATE TABLE IF NOT EXISTS picks (
    player_id bigint NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    match_id bigint NOT NULL REFERENCES matches(id),
    home int NOT NULL CHECK (home BETWEEN 0 AND 20),
    away int NOT NULL CHECK (away BETWEEN 0 AND 20),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (player_id, match_id)
  )`,
  // Temporadas terminadas, para no volver a pedirlas (services/seasonStore.ts).
  `ALTER TABLE groups ADD COLUMN IF NOT EXISTS joker_from timestamptz, ADD COLUMN IF NOT EXISTS joker_until timestamptz`,
  // El partido que cada uno eligió para que valga doble: uno por fecha y por grupo.
  `CREATE TABLE IF NOT EXISTS jokers (
    group_id bigint NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    player_id bigint NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    round timestamptz NOT NULL,
    match_id bigint NOT NULL REFERENCES matches(id),
    PRIMARY KEY (group_id, player_id, round)
  )`,
  `CREATE TABLE IF NOT EXISTS past_seasons (
    key text PRIMARY KEY,
    matches jsonb NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Resultados de la temporada en curso, por si la fuente retrocede (services/seasonStore.ts).
  `CREATE TABLE IF NOT EXISTS known_results (
    key text PRIMARY KEY,
    results jsonb NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Un renglón por dispositivo con avisos activados (reminders.ts).
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint text PRIMARY KEY,
    player_id bigint NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    p256dh text NOT NULL,
    auth text NOT NULL,
    reminded_at timestamptz,
    reminded_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS push_subscriptions_player ON push_subscriptions (player_id)`,
  `CREATE TABLE IF NOT EXISTS settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL
  )`,
];

let database: Database | null = null;
let ready: Promise<void> | null = null;

export const isDatabaseConfigured = () => database !== null || Boolean(process.env.DATABASE_URL?.trim());

/** Solo para pruebas. */
export function useDatabase(db: Database | null) {
  database = db;
  ready = null;
}

/** Conecta y crea las tablas la primera vez. */
export async function getDatabase(): Promise<Database> {
  if (!database) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL?.trim(),
      max: 5,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 30_000,
    });
    // La base gratuita se duerme y corta las conexiones ociosas: no debe tirar el servidor.
    pool.on("error", (err) => console.warn(`[prode] conexión cerrada: ${err.message}`));
    database = pool as unknown as Database;
  }
  const db = database;
  ready ??= (async () => {
    for (const statement of SCHEMA) await db.query(statement);
  })();
  try {
    await ready;
  } catch (err) {
    ready = null; // Si falló por la conexión, el próximo pedido vuelve a intentar.
    throw err;
  }
  return db;
}
