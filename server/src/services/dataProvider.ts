import { getLeagueBySlug } from "../config/leagues";
import { Fixture, LeagueAverages, Team, TeamStats } from "../types";
import { fetchLeagueStandingsStats, fetchUpcomingFixtures, isLiveModeAvailable } from "./apiFootballClient";
import { getOrFetch } from "./cache";
import {
  getMockFixtures,
  getMockLeagueAverages,
  getMockTeamStats,
  getMockTeams,
} from "../data/mock/mockDataService";

const CACHE_TTL_MS = (Number(process.env.CACHE_TTL_MINUTES) || 30) * 60 * 1000;

export type DataSource = "live" | "demo";

export interface LeagueDataset {
  teams: Team[];
  fixtures: Fixture[];
  statsByTeamId: Map<number, TeamStats>;
  averages: LeagueAverages;
  source: DataSource;
}

let liveModeWarned = false;

async function tryLiveDataset(leagueSlug: string): Promise<LeagueDataset | null> {
  const league = getLeagueBySlug(leagueSlug);
  if (!league || !isLiveModeAvailable()) return null;

  try {
    return await getOrFetch(`live-dataset:${leagueSlug}`, CACHE_TTL_MS, async () => {
      const [fixtures, stats] = await Promise.all([
        fetchUpcomingFixtures(league),
        fetchLeagueStandingsStats(league),
      ]);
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
