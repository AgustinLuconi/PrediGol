import { Fixture, LeagueAverages, MatchResult, Team, TeamStats } from "../../types";
import { getLeagueBySlug } from "../../config/leagues";
import { TEAM_LISTS } from "./teamLists";

/**
 * Promedios de goles base por competición, usados como semilla del modelo
 * estadístico en modo demo. Reflejan aproximadamente el nivel goleador real
 * de cada torneo (las ligas ofensivas como la Bundesliga rinden más goles
 * que competiciones más cerradas como Libertadores).
 */
const LEAGUE_GOAL_BASELINE: Record<string, { home: number; away: number }> = {
  "premier-league": { home: 1.55, away: 1.25 },
  "la-liga": { home: 1.45, away: 1.15 },
  "serie-a": { home: 1.5, away: 1.15 },
  bundesliga: { home: 1.65, away: 1.35 },
  "ligue-1": { home: 1.45, away: 1.15 },
  "liga-profesional-argentina": { home: 1.35, away: 1.05 },
  brasileirao: { home: 1.4, away: 1.1 },
  "champions-league": { home: 1.55, away: 1.2 },
  libertadores: { home: 1.3, away: 1.0 },
  mundial: { home: 1.35, away: 1.05 },
};

/** Generador pseudoaleatorio determinístico (mulberry32) para datos demo estables. */
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

interface LeagueMockData {
  teams: Team[];
  statsByTeamId: Map<number, TeamStats>;
  fixtures: Fixture[];
  averages: LeagueAverages;
}

const cache = new Map<string, LeagueMockData>();

function buildLeagueMockData(leagueSlug: string): LeagueMockData {
  const league = getLeagueBySlug(leagueSlug);
  const names = TEAM_LISTS[leagueSlug];
  if (!league || !names) {
    throw new Error(`No hay datos demo configurados para la liga "${leagueSlug}"`);
  }

  const baseline = LEAGUE_GOAL_BASELINE[leagueSlug] ?? { home: 1.4, away: 1.1 };
  const rng = mulberry32(hashString(leagueSlug) >>> 0);

  const teams: Team[] = names.map((name, idx) => ({
    id: hashString(`${leagueSlug}-${name}`) >>> 0,
    name,
    shortName: name.length > 12 ? name.slice(0, 3).toUpperCase() : name,
    leagueSlug,
  }));

  const statsByTeamId = new Map<number, TeamStats>();

  teams.forEach((team, idx) => {
    // Los equipos al inicio de la lista son "más fuertes" (favoritos habituales de cada torneo).
    const rankFactor = 1 - (idx / teams.length) * 0.55; // ~1.0 (mejor) .. ~0.45 (peor)
    const noise = () => 0.85 + rng() * 0.3; // variación aleatoria +-15%

    const homeMatches = 10 + Math.floor(rng() * 6); // 10-15
    const awayMatches = 10 + Math.floor(rng() * 6);

    const attackStrength = rankFactor * noise();
    const defenseStrength = (1 / rankFactor) * noise(); // equipos débiles conceden más

    const goalsScoredHome = baseline.home * attackStrength * homeMatches;
    const goalsScoredAway = baseline.away * attackStrength * awayMatches;
    const goalsConcededHome = baseline.away * defenseStrength * homeMatches;
    const goalsConcededAway = baseline.home * defenseStrength * awayMatches;

    const winProbability = 0.25 + rankFactor * 0.35; // equipos top ganan más seguido su forma reciente
    const form: MatchResult[] = Array.from({ length: 5 }, () => {
      const r = rng();
      if (r < winProbability) return "W";
      if (r < winProbability + 0.25) return "D";
      return "L";
    });

    statsByTeamId.set(team.id, {
      teamId: team.id,
      teamName: team.name,
      leagueSlug,
      homeMatchesPlayed: homeMatches,
      awayMatchesPlayed: awayMatches,
      goalsScoredHome,
      goalsScoredAway,
      goalsConcededHome,
      goalsConcededAway,
      form,
    });
  });

  const fixtures: Fixture[] = [];
  const shuffled = [...teams];
  // Barajado determinístico simple para variar los cruces sin depender del orden de fuerza.
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const now = Date.now();
  let fixtureIndex = 0;
  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    const dayOffset = 1 + Math.floor(fixtureIndex / 3) * 2 + (fixtureIndex % 3); // esparce partidos en próximos ~14 días
    const hour = [15, 17, 19, 21][fixtureIndex % 4];
    const date = new Date(now + dayOffset * 24 * 60 * 60 * 1000);
    date.setUTCHours(hour, 0, 0, 0);

    fixtures.push({
      id: hashString(`${leagueSlug}-fixture-${fixtureIndex}`) >>> 0,
      leagueSlug,
      date: date.toISOString(),
      homeTeam: shuffled[i],
      awayTeam: shuffled[i + 1],
      round: "Próxima fecha",
    });
    fixtureIndex++;
  }

  fixtures.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return {
    teams,
    statsByTeamId,
    fixtures,
    averages: { leagueSlug, avgGoalsHome: baseline.home, avgGoalsAway: baseline.away },
  };
}

function getLeagueMockData(leagueSlug: string): LeagueMockData {
  let data = cache.get(leagueSlug);
  if (!data) {
    data = buildLeagueMockData(leagueSlug);
    cache.set(leagueSlug, data);
  }
  return data;
}

export function getMockTeams(leagueSlug: string): Team[] {
  return getLeagueMockData(leagueSlug).teams;
}

export function getMockFixtures(leagueSlug: string): Fixture[] {
  return getLeagueMockData(leagueSlug).fixtures;
}

export function getMockTeamStats(leagueSlug: string): Map<number, TeamStats> {
  return getLeagueMockData(leagueSlug).statsByTeamId;
}

export function getMockLeagueAverages(leagueSlug: string): LeagueAverages {
  return getLeagueMockData(leagueSlug).averages;
}

export function getMockFixtureById(leagueSlug: string, fixtureId: number): Fixture | undefined {
  return getLeagueMockData(leagueSlug).fixtures.find((f) => f.id === fixtureId);
}
