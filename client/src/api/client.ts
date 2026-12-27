import { DataSource, Fixture, LeagueConfig, MatchEvaluation, MatchPrediction, MatchPreview, ModelAccuracy, PredictionResult, Scorer, Standings, Team, TeamStats } from "../types";

const BASE_URL = "/api";

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`).catch(() => {
    throw new Error("No hubo respuesta del servidor");
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Error ${res.status} al consultar ${path}`);
  }
  return res.json() as Promise<T>;
}

export function getLeagues(): Promise<{ leagues: LeagueConfig[] }> {
  return request("/leagues");
}

export function getFixtures(
  leagueSlug: string
): Promise<{ league: LeagueConfig; source: DataSource; historicalMatchesUsed?: number; fixtures: Fixture[] }> {
  return request(`/leagues/${leagueSlug}/fixtures`);
}

export function getTeams(leagueSlug: string): Promise<{
  league: LeagueConfig;
  source: DataSource;
  historicalMatchesUsed?: number;
  resultsUntil?: string;
  teams: (Team & { stats: TeamStats | null })[];
}> {
  return request(`/leagues/${leagueSlug}/teams`);
}

export function getScorers(leagueSlug: string): Promise<{ gameweek: number; players: Scorer[] }> {
  return request(`/leagues/${leagueSlug}/scorers`);
}

export function getStandings(leagueSlug: string): Promise<Standings> {
  return request(`/leagues/${leagueSlug}/standings`);
}

export function getPrediction(
  leagueSlug: string,
  fixtureId: number
): Promise<{ fixture: Fixture; prediction: PredictionResult }> {
  return request(`/leagues/${leagueSlug}/fixtures/${fixtureId}/predict`);
}

export function getPreview(leagueSlug: string, fixtureId: number): Promise<MatchPreview> {
  return request(`/leagues/${leagueSlug}/fixtures/${fixtureId}/preview`);
}

export function simulateMatch(leagueSlug: string, home: number, away: number): Promise<MatchPrediction> {
  return request(`/leagues/${leagueSlug}/simulate?home=${home}&away=${away}`);
}

export function getAllPredictions(leagueSlug: string): Promise<{
  league: LeagueConfig;
  source: DataSource;
  historicalMatchesUsed?: number;
  resultsUntil?: string;
  predictions: { fixture: Fixture; prediction: PredictionResult }[];
}> {
  return request(`/leagues/${leagueSlug}/predictions`);
}

export interface Results {
  source: DataSource;
  resultsUntil?: string;
  accuracy: ModelAccuracy | null;
  results: MatchEvaluation[];
}

/** Los últimos resultados, o solo los de `ids`. */
export function getResults(leagueSlug: string, ids?: string[]): Promise<Results> {
  return request(`/leagues/${leagueSlug}/results${ids ? `?ids=${ids.join(",")}` : ""}`);
}

export interface HistoryStatus {
  leagueSlug: string;
  totalMatches: number;
  seasons: { season: number; matchesCount: number; ingestedAt: string }[];
  lastIngestedAt: string | null;
}

export function getHistoryStatus(leagueSlug: string): Promise<{ league: LeagueConfig; status: HistoryStatus }> {
  return request(`/leagues/${leagueSlug}/history-status`);
}
