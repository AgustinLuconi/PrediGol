import { Router } from "express";
import { LEAGUES, getLeagueBySlug } from "../config/leagues";
import { getFixtureWithTeams, getLeagueDataset } from "../services/dataProvider";
import { predictMatch } from "../services/predictionEngine";
import { isLiveModeAvailable } from "../services/apiFootballClient";
import { getHistoryStatus } from "../services/historicalDataProvider";
import { TeamStats } from "../types";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", liveMode: isLiveModeAvailable() });
});

apiRouter.get("/leagues", (_req, res) => {
  res.json({ leagues: LEAGUES });
});

apiRouter.get("/leagues/:slug", (req, res) => {
  const league = getLeagueBySlug(req.params.slug);
  if (!league) {
    return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });
  }
  res.json({ league });
});

apiRouter.get("/leagues/:slug/teams", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });

    const dataset = await getLeagueDataset(league.slug);
    const teams = dataset.teams.map((team) => ({
      ...team,
      stats: dataset.statsByTeamId.get(team.id) ?? null,
    }));
    res.json({ league, source: dataset.source, historicalMatchesUsed: dataset.historicalMatchesUsed, teams });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/leagues/:slug/fixtures", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });

    const dataset = await getLeagueDataset(league.slug);
    res.json({
      league,
      source: dataset.source,
      historicalMatchesUsed: dataset.historicalMatchesUsed,
      fixtures: dataset.fixtures,
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/leagues/:slug/history-status", (req, res) => {
  const league = getLeagueBySlug(req.params.slug);
  if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });
  res.json({ league, status: getHistoryStatus(league.slug) });
});

function safeTeamStats(teamId: number, teamName: string, leagueSlug: string, statsMap: Map<number, TeamStats>): TeamStats {
  return (
    statsMap.get(teamId) ?? {
      teamId,
      teamName,
      leagueSlug,
      homeMatchesPlayed: 0,
      awayMatchesPlayed: 0,
      goalsScoredHome: 0,
      goalsScoredAway: 0,
      goalsConcededHome: 0,
      goalsConcededAway: 0,
      form: [],
    }
  );
}

apiRouter.get("/leagues/:slug/fixtures/:fixtureId/predict", async (req, res, next) => {
  try {
    const { slug, fixtureId } = req.params;
    const league = getLeagueBySlug(slug);
    if (!league) return res.status(404).json({ error: `Liga "${slug}" no encontrada` });

    const result = await getFixtureWithTeams(slug, Number(fixtureId));
    if (!result) return res.status(404).json({ error: `Partido "${fixtureId}" no encontrado en "${slug}"` });

    const { dataset, fixture } = result;
    const homeStats = safeTeamStats(fixture.homeTeam.id, fixture.homeTeam.name, slug, dataset.statsByTeamId);
    const awayStats = safeTeamStats(fixture.awayTeam.id, fixture.awayTeam.name, slug, dataset.statsByTeamId);

    const prediction = predictMatch(fixture, homeStats, awayStats, dataset.averages, dataset.source);
    res.json({ fixture, prediction });
  } catch (err) {
    next(err);
  }
});

apiRouter.get("/leagues/:slug/predictions", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });

    const dataset = await getLeagueDataset(league.slug);
    const predictions = dataset.fixtures.map((fixture) => {
      const homeStats = safeTeamStats(fixture.homeTeam.id, fixture.homeTeam.name, league.slug, dataset.statsByTeamId);
      const awayStats = safeTeamStats(fixture.awayTeam.id, fixture.awayTeam.name, league.slug, dataset.statsByTeamId);
      return {
        fixture,
        prediction: predictMatch(fixture, homeStats, awayStats, dataset.averages, dataset.source),
      };
    });

    res.json({
      league,
      source: dataset.source,
      historicalMatchesUsed: dataset.historicalMatchesUsed,
      predictions,
    });
  } catch (err) {
    next(err);
  }
});
