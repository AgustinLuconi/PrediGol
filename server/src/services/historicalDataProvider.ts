import { LeagueAverages, MatchResult, PlayedMatch, Team, TeamStats } from "../types";
import { WeightedMatch, blendXg, fitStrengths } from "./teamStrength";
import {
  countMatchesForLeague,
  getFinishedMatchesForLeague,
  getIngestionStatus,
  RawMatchRow,
  IngestionStatus,
} from "../db/historicalRepository";

/** Con menos partidos que esto, se prefiere la tabla de posiciones en vivo (más confiable con poca muestra). */
export const MIN_MATCHES_FOR_TRUST = 30;

/**
 * Vida media del decaimiento exponencial aplicado a partidos viejos, en días.
 * ~260 días (poco más de 8 meses) hace que un partido de la temporada pasada
 * todavía pese pero un partido de hace 2-3 años casi no influya.
 */
const HALF_LIFE_DAYS = 260;

function decayWeight(matchDateIso: string, nowMs: number): number {
  const daysAgo = Math.max(0, (nowMs - new Date(matchDateIso).getTime()) / (1000 * 60 * 60 * 24));
  return Math.pow(0.5, daysAgo / HALF_LIFE_DAYS);
}

function resultFor(goalsFor: number, goalsAgainst: number): MatchResult {
  if (goalsFor > goalsAgainst) return "W";
  if (goalsFor === goalsAgainst) return "D";
  return "L";
}

interface Accumulator {
  teamId: number;
  teamName: string;
  homeWeight: number;
  awayWeight: number;
  goalsScoredHome: number;
  goalsConcededHome: number;
  goalsScoredAway: number;
  goalsConcededAway: number;
  recentMatches: { date: string; result: MatchResult }[];
}

export interface HistoricalDataset {
  teams: Team[];
  statsByTeamId: Map<number, TeamStats>;
  averages: LeagueAverages;
  matchesUsed: number;
  /** Los mismos partidos, para recalcular la fuerza con otro punto de partida. */
  matches: WeightedMatch[];
}

export function hasSufficientHistoricalData(leagueSlug: string, minMatches = MIN_MATCHES_FOR_TRUST): boolean {
  return countMatchesForLeague(leagueSlug) >= minMatches;
}

/** Igual que computeHistoricalDataset, pero con partidos de cualquier fuente y a una fecha dada. */
export function datasetFromMatches(leagueSlug: string, played: PlayedMatch[], now = Date.now()): HistoricalDataset {
  return computeFromRows(
    leagueSlug,
    played.map((m) => ({
      fixture_id: m.id,
      date: m.date,
      home_team_id: m.homeTeam.id,
      home_team_name: m.homeTeam.name,
      away_team_id: m.awayTeam.id,
      away_team_name: m.awayTeam.name,
      home_goals: m.homeGoals,
      away_goals: m.awayGoals,
      xg: m.xg,
    })),
    now
  );
}

/**
 * Calcula estadísticas por equipo a partir del historial guardado localmente,
 * ponderando cada partido según su antigüedad (los más recientes pesan más).
 * Esto reemplaza la foto de la tabla de posiciones actual por una estimación
 * basada en varias temporadas, que es lo que realmente mejora la precisión
 * del modelo de Poisson.
 */
export function computeHistoricalDataset(leagueSlug: string): HistoricalDataset {
  return computeFromRows(leagueSlug, getFinishedMatchesForLeague(leagueSlug), Date.now());
}

/** `rows` debe venir ordenado por fecha ascendente. */
function computeFromRows(leagueSlug: string, rows: (RawMatchRow & Pick<PlayedMatch, "xg">)[], now: number): HistoricalDataset {
  const acc = new Map<number, Accumulator>();

  function getAcc(id: number, name: string): Accumulator {
    let entry = acc.get(id);
    if (!entry) {
      entry = {
        teamId: id,
        teamName: name,
        homeWeight: 0,
        awayWeight: 0,
        goalsScoredHome: 0,
        goalsConcededHome: 0,
        goalsScoredAway: 0,
        goalsConcededAway: 0,
        recentMatches: [],
      };
      acc.set(id, entry);
    }
    return entry;
  }

  let totalHomeGoalsWeighted = 0;
  let totalHomeWeight = 0;
  let totalAwayGoalsWeighted = 0;
  let totalAwayWeight = 0;

  const matches: WeightedMatch[] = [];
  for (const row of rows) {
    const weight = decayWeight(row.date, now);
    matches.push({
      homeId: row.home_team_id,
      awayId: row.away_team_id,
      homeGoals: row.home_goals,
      awayGoals: row.away_goals,
      date: Date.parse(row.date),
      weight,
      xg: row.xg,
    });
    const home = getAcc(row.home_team_id, row.home_team_name);
    const away = getAcc(row.away_team_id, row.away_team_name);

    home.homeWeight += weight;
    home.goalsScoredHome += weight * row.home_goals;
    home.goalsConcededHome += weight * row.away_goals;
    home.recentMatches.push({ date: row.date, result: resultFor(row.home_goals, row.away_goals) });

    away.awayWeight += weight;
    away.goalsScoredAway += weight * row.away_goals;
    away.goalsConcededAway += weight * row.home_goals;
    away.recentMatches.push({ date: row.date, result: resultFor(row.away_goals, row.home_goals) });

    totalHomeGoalsWeighted += weight * row.home_goals;
    totalHomeWeight += weight;
    totalAwayGoalsWeighted += weight * row.away_goals;
    totalAwayWeight += weight;
  }

  const averages: LeagueAverages = {
    leagueSlug,
    avgGoalsHome: totalHomeWeight > 0 ? totalHomeGoalsWeighted / totalHomeWeight : 1.4,
    avgGoalsAway: totalAwayWeight > 0 ? totalAwayGoalsWeighted / totalAwayWeight : 1.1,
  };
  const measured = blendXg(matches);
  const strengths = fitStrengths(measured, averages);

  const teams: Team[] = [];
  const statsByTeamId = new Map<number, TeamStats>();

  for (const entry of acc.values()) {
    teams.push({ id: entry.teamId, name: entry.teamName, shortName: entry.teamName, leagueSlug });

    const form = entry.recentMatches
      .slice()
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-5)
      .map((m) => m.result);

    statsByTeamId.set(entry.teamId, {
      teamId: entry.teamId,
      teamName: entry.teamName,
      leagueSlug,
      homeMatchesPlayed: Number(entry.homeWeight.toFixed(3)),
      awayMatchesPlayed: Number(entry.awayWeight.toFixed(3)),
      goalsScoredHome: Number(entry.goalsScoredHome.toFixed(3)),
      goalsConcededHome: Number(entry.goalsConcededHome.toFixed(3)),
      goalsScoredAway: Number(entry.goalsScoredAway.toFixed(3)),
      goalsConcededAway: Number(entry.goalsConcededAway.toFixed(3)),
      form,
      strength: strengths.get(entry.teamId),
    });
  }

  return { teams, statsByTeamId, averages, matchesUsed: rows.length, matches: measured };
}

export function getHistoryStatus(leagueSlug: string): IngestionStatus {
  return getIngestionStatus(leagueSlug);
}
