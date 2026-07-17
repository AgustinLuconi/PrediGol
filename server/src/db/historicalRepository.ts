import { getDb } from "./connection";

export interface StoredMatch {
  fixtureId: number;
  leagueSlug: string;
  season: number;
  date: string;
  homeTeamId: number;
  homeTeamName: string;
  awayTeamId: number;
  awayTeamName: string;
  homeGoals: number;
  awayGoals: number;
  status: string;
}

export function upsertMatches(matches: StoredMatch[]): void {
  if (matches.length === 0) return;
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO matches (
      fixture_id, league_slug, season, date,
      home_team_id, home_team_name, away_team_id, away_team_name,
      home_goals, away_goals, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(fixture_id) DO UPDATE SET
      date = excluded.date,
      home_goals = excluded.home_goals,
      away_goals = excluded.away_goals,
      status = excluded.status
  `);

  db.exec("BEGIN");
  try {
    for (const m of matches) {
      stmt.run(
        m.fixtureId,
        m.leagueSlug,
        m.season,
        m.date,
        m.homeTeamId,
        m.homeTeamName,
        m.awayTeamId,
        m.awayTeamName,
        m.homeGoals,
        m.awayGoals,
        m.status
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function recordIngestion(leagueSlug: string, season: number, matchesCount: number): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO ingestion_meta (league_slug, season, matches_count, ingested_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(league_slug, season) DO UPDATE SET
       matches_count = excluded.matches_count,
       ingested_at = excluded.ingested_at`
  ).run(leagueSlug, season, matchesCount, new Date().toISOString());
}

export interface RawMatchRow {
  fixture_id: number;
  date: string;
  home_team_id: number;
  home_team_name: string;
  away_team_id: number;
  away_team_name: string;
  home_goals: number;
  away_goals: number;
}

export function getFinishedMatchesForLeague(leagueSlug: string): RawMatchRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT fixture_id, date, home_team_id, home_team_name, away_team_id, away_team_name, home_goals, away_goals
       FROM matches WHERE league_slug = ? AND status = 'FT'
       ORDER BY date ASC`
    )
    .all(leagueSlug) as unknown as RawMatchRow[];
}

export function countMatchesForLeague(leagueSlug: string): number {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as count FROM matches WHERE league_slug = ? AND status = 'FT'`).get(leagueSlug) as
    | { count: number }
    | undefined;
  return row?.count ?? 0;
}

export interface IngestionStatus {
  leagueSlug: string;
  totalMatches: number;
  seasons: { season: number; matchesCount: number; ingestedAt: string }[];
  lastIngestedAt: string | null;
}

export function getIngestionStatus(leagueSlug: string): IngestionStatus {
  const db = getDb();
  const rows = db
    .prepare(`SELECT season, matches_count, ingested_at FROM ingestion_meta WHERE league_slug = ? ORDER BY season DESC`)
    .all(leagueSlug) as unknown as { season: number; matches_count: number; ingested_at: string }[];

  return {
    leagueSlug,
    totalMatches: countMatchesForLeague(leagueSlug),
    seasons: rows.map((r) => ({ season: r.season, matchesCount: r.matches_count, ingestedAt: r.ingested_at })),
    lastIngestedAt: rows[0]?.ingested_at ?? null,
  };
}
