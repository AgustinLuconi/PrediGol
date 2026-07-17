import { DataSource, Fixture, LeagueConfig, PredictionResult, Team, TeamStats } from "../types";

const BASE_URL = "/api";

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`);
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
): Promise<{ league: LeagueConfig; source: DataSource; fixtures: Fixture[] }> {
  return request(`/leagues/${leagueSlug}/fixtures`);
}

export function getTeams(
  leagueSlug: string
): Promise<{ league: LeagueConfig; source: DataSource; teams: (Team & { stats: TeamStats | null })[] }> {
  return request(`/leagues/${leagueSlug}/teams`);
}

export function getPrediction(
  leagueSlug: string,
  fixtureId: number
): Promise<{ fixture: Fixture; prediction: PredictionResult }> {
  return request(`/leagues/${leagueSlug}/fixtures/${fixtureId}/predict`);
}

export function getAllPredictions(
  leagueSlug: string
): Promise<{ league: LeagueConfig; source: DataSource; predictions: { fixture: Fixture; prediction: PredictionResult }[] }> {
  return request(`/leagues/${leagueSlug}/predictions`);
}
