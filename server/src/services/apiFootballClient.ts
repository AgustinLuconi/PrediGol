import axios from "axios";
import { Fixture, LeagueAverages, MatchResult, Team, TeamStats } from "../types";
import { LeagueConfig } from "../types";

const API_HOST = process.env.API_FOOTBALL_HOST || "v3.football.api-sports.io";
const API_KEY = process.env.API_FOOTBALL_KEY;
const SEASON = Number(process.env.API_FOOTBALL_SEASON) || new Date().getFullYear();

export function isLiveModeAvailable(): boolean {
  return Boolean(API_KEY && API_KEY.trim().length > 0);
}

const http = axios.create({
  baseURL: `https://${API_HOST}`,
  timeout: 10_000,
  headers: API_KEY ? { "x-apisports-key": API_KEY } : undefined,
});

interface ApiFixtureResponse {
  response: Array<{
    fixture: { id: number; date: string; venue: { name: string | null } };
    league: { round: string };
    teams: {
      home: { id: number; name: string; logo: string };
      away: { id: number; name: string; logo: string };
    };
  }>;
}

interface ApiStandingsResponse {
  response: Array<{
    league: {
      standings: Array<
        Array<{
          team: { id: number; name: string; logo: string };
          form: string | null;
          all: { played: number; goals: { for: number; against: number } };
          home: { played: number; goals: { for: number; against: number } };
          away: { played: number; goals: { for: number; against: number } };
        }>
      >;
    };
  }>;
}

function parseForm(form: string | null): MatchResult[] {
  if (!form) return [];
  return form
    .split("")
    .filter((c) => c === "W" || c === "D" || c === "L")
    .map((c) => c as MatchResult)
    .slice(-5);
}

export async function fetchUpcomingFixtures(league: LeagueConfig, count = 12): Promise<Fixture[]> {
  const { data } = await http.get<ApiFixtureResponse>("/fixtures", {
    params: { league: league.apiFootballId, season: SEASON, next: count },
  });

  return data.response.map((item) => {
    const homeTeam: Team = {
      id: item.teams.home.id,
      name: item.teams.home.name,
      shortName: item.teams.home.name,
      logo: item.teams.home.logo,
      leagueSlug: league.slug,
    };
    const awayTeam: Team = {
      id: item.teams.away.id,
      name: item.teams.away.name,
      shortName: item.teams.away.name,
      logo: item.teams.away.logo,
      leagueSlug: league.slug,
    };
    return {
      id: item.fixture.id,
      leagueSlug: league.slug,
      date: item.fixture.date,
      homeTeam,
      awayTeam,
      venue: item.fixture.venue?.name ?? undefined,
      round: item.league.round,
    };
  });
}

interface ApiFinishedFixtureResponse {
  response: Array<{
    fixture: { id: number; date: string; status: { short: string } };
    teams: {
      home: { id: number; name: string };
      away: { id: number; name: string };
    };
    goals: { home: number | null; away: number | null };
  }>;
}

export interface FinishedMatch {
  fixtureId: number;
  date: string;
  homeTeamId: number;
  homeTeamName: string;
  awayTeamId: number;
  awayTeamName: string;
  homeGoals: number;
  awayGoals: number;
  status: string;
}

/**
 * Trae todos los partidos ya finalizados ("Full Time") de una liga en una
 * temporada puntual. Se usa para poblar el historial local (ver
 * src/scripts/ingestHistoricalData.ts), a diferencia de fetchUpcomingFixtures
 * que sólo trae los próximos partidos a jugarse.
 */
export async function fetchFinishedFixtures(league: LeagueConfig, season: number): Promise<FinishedMatch[]> {
  const { data } = await http.get<ApiFinishedFixtureResponse>("/fixtures", {
    params: { league: league.apiFootballId, season, status: "FT" },
  });

  return data.response
    .filter((item) => item.goals.home !== null && item.goals.away !== null)
    .map((item) => ({
      fixtureId: item.fixture.id,
      date: item.fixture.date,
      homeTeamId: item.teams.home.id,
      homeTeamName: item.teams.home.name,
      awayTeamId: item.teams.away.id,
      awayTeamName: item.teams.away.name,
      homeGoals: item.goals.home as number,
      awayGoals: item.goals.away as number,
      status: item.fixture.status.short,
    }));
}

export interface LiveStatsResult {
  teams: Team[];
  statsByTeamId: Map<number, TeamStats>;
  averages: LeagueAverages;
}

export async function fetchLeagueStandingsStats(league: LeagueConfig): Promise<LiveStatsResult> {
  const { data } = await http.get<ApiStandingsResponse>("/standings", {
    params: { league: league.apiFootballId, season: SEASON },
  });

  const groups = data.response[0]?.league?.standings ?? [];
  const rows = groups.flat();
  if (rows.length === 0) {
    throw new Error(`Sin datos de standings para "${league.slug}" en la temporada ${SEASON}`);
  }

  const teams: Team[] = [];
  const statsByTeamId = new Map<number, TeamStats>();

  let totalHomeGoals = 0;
  let totalHomeMatches = 0;
  let totalAwayGoals = 0;
  let totalAwayMatches = 0;

  for (const row of rows) {
    const team: Team = {
      id: row.team.id,
      name: row.team.name,
      shortName: row.team.name,
      logo: row.team.logo,
      leagueSlug: league.slug,
    };
    teams.push(team);

    statsByTeamId.set(team.id, {
      teamId: team.id,
      teamName: team.name,
      leagueSlug: league.slug,
      homeMatchesPlayed: row.home.played,
      awayMatchesPlayed: row.away.played,
      goalsScoredHome: row.home.goals.for,
      goalsConcededHome: row.home.goals.against,
      goalsScoredAway: row.away.goals.for,
      goalsConcededAway: row.away.goals.against,
      form: parseForm(row.form),
    });

    totalHomeGoals += row.home.goals.for;
    totalHomeMatches += row.home.played;
    totalAwayGoals += row.away.goals.for;
    totalAwayMatches += row.away.played;
  }

  const averages: LeagueAverages = {
    leagueSlug: league.slug,
    avgGoalsHome: totalHomeMatches > 0 ? totalHomeGoals / totalHomeMatches : 1.4,
    avgGoalsAway: totalAwayMatches > 0 ? totalAwayGoals / totalAwayMatches : 1.1,
  };

  return { teams, statsByTeamId, averages };
}
