import { getLeagueBySlug } from "../config/leagues";
import { DataSource, Fixture, LeagueAverages, Team, TeamStats } from "../types";
import { fetchLeagueStandingsStats, fetchUpcomingFixtures, isLiveModeAvailable } from "./apiFootballClient";
import { computeHistoricalDataset, hasSufficientHistoricalData } from "./historicalDataProvider";
import { getOrFetch } from "./cache";
import {
  getMockFixtures,
  getMockLeagueAverages,
  getMockTeamStats,
  getMockTeams,
} from "../data/mock/mockDataService";

const CACHE_TTL_MS = (Number(process.env.CACHE_TTL_MINUTES) || 30) * 60 * 1000;

export interface LeagueDataset {
  teams: Team[];
  fixtures: Fixture[];
  statsByTeamId: Map<number, TeamStats>;
  averages: LeagueAverages;
  source: DataSource;
  historicalMatchesUsed?: number;
}

let liveModeWarned = false;

function mergeTeams(primary: Team[], secondary: Team[]): Team[] {
  const byId = new Map<number, Team>();
  for (const team of secondary) byId.set(team.id, team);
  for (const team of primary) byId.set(team.id, team); // primary gana si hay colisión de id
  return [...byId.values()];
}

/**
 * Las estadísticas "en vivo" y las "históricas" sólo tienen sentido combinadas
 * con partidos que vengan de la misma API (comparten el espacio de ids de
 * equipo de API-FOOTBALL). Por eso el historial local nunca se mezcla con los
 * fixtures de demostración, que usan ids sintéticos propios.
 */
async function tryLiveDataset(leagueSlug: string): Promise<LeagueDataset | null> {
  const league = getLeagueBySlug(leagueSlug);
  if (!league || !isLiveModeAvailable()) return null;

  try {
    return await getOrFetch(`live-dataset:${leagueSlug}`, CACHE_TTL_MS, async () => {
      const fixtures = await fetchUpcomingFixtures(league);
      if (fixtures.length === 0) return null;

      if (hasSufficientHistoricalData(league.slug)) {
        const historical = computeHistoricalDataset(league.slug);
        return {
          teams: mergeTeams(historical.teams, [
            ...fixtures.map((f) => f.homeTeam),
            ...fixtures.map((f) => f.awayTeam),
          ]),
          fixtures,
          statsByTeamId: historical.statsByTeamId,
          averages: historical.averages,
          source: "historical" as const,
          historicalMatchesUsed: historical.matchesUsed,
        };
      }

      const stats = await fetchLeagueStandingsStats(league);
      return {
        teams: stats.teams,
        fixtures,
        statsByTeamId: stats.statsByTeamId,
        averages: stats.averages,
        source: "live" as const,
      };
    });
  } catch (err) {
    if (!liveModeWarned) {
      liveModeWarned = true;
      console.warn(
        `[dataProvider] No se pudieron obtener datos en vivo (${(err as Error).message}). ` +
          "Usando datos de demostración como respaldo."
      );
    }
    return null;
  }
}

function demoDataset(leagueSlug: string): LeagueDataset {
  return {
    teams: getMockTeams(leagueSlug),
    fixtures: getMockFixtures(leagueSlug),
    statsByTeamId: getMockTeamStats(leagueSlug),
    averages: getMockLeagueAverages(leagueSlug),
    source: "demo",
  };
}

export async function getLeagueDataset(leagueSlug: string): Promise<LeagueDataset> {
  const league = getLeagueBySlug(leagueSlug);
  if (!league) {
    throw new Error(`Liga desconocida: "${leagueSlug}"`);
  }
  const live = await tryLiveDataset(leagueSlug);
  if (live && live.fixtures.length > 0 && live.statsByTeamId.size > 0) {
    return live;
  }
  return demoDataset(leagueSlug);
}

export async function getFixtureWithTeams(
  leagueSlug: string,
  fixtureId: number
): Promise<{ dataset: LeagueDataset; fixture: Fixture } | null> {
  const dataset = await getLeagueDataset(leagueSlug);
  const fixture = dataset.fixtures.find((f) => f.id === fixtureId);
  if (!fixture) return null;
  return { dataset, fixture };
}
