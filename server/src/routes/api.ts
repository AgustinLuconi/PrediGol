import { Router } from "express";
import { getLeagueBySlug } from "../config/leagues";
import { availableLeagues, getEvaluations, getFixtureWithTeams, getLeagueDataset, getStandings } from "../services/dataProvider";
import { summarize } from "../services/modelEvaluation";
import { predictMatch } from "../services/predictionEngine";
import { buildPreview } from "../services/preview";
import { getScorers } from "../services/premierExtras";
import { isFootballDataAvailable } from "../services/footballDataClient";
import { isLiveModeAvailable } from "../services/apiFootballClient";
import { isDatabaseConfigured } from "../groups/database";
import { getHistoryStatus } from "../services/historicalDataProvider";
import { TeamStats } from "../types";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", liveMode: isLiveModeAvailable(), footballData: isFootballDataAvailable(), groups: isDatabaseConfigured() });
});

apiRouter.get("/leagues", (_req, res) => {
  res.json({ leagues: availableLeagues() });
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
    res.json({ league, source: dataset.source, historicalMatchesUsed: dataset.historicalMatchesUsed,
      resultsUntil: dataset.resultsUntil, teams });
  } catch (err) {
    next(err);
  }
});

/** Goleadores: por ahora, solo donde hay una fuente gratuita (Premier League). */
apiRouter.get("/leagues/:slug/scorers", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });
    const { teams, resultsUntil } = await getLeagueDataset(league.slug);
    const scorers = await getScorers(league.slug, teams, resultsUntil ?? new Date().toISOString()).catch((err: Error) => {
      console.warn(`[premier] sin goleadores: ${err.message}`);
      return null;
    });
    if (!scorers) return res.status(404).json({ error: `No hay goleadores de ${league.name} en este momento` });
    res.json(scorers);
  } catch (err) {
    next(err);
  }
});

/** Tabla de posiciones y chances de terminar en cada zona. */
apiRouter.get("/leagues/:slug/standings", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });
    const dataset = await getLeagueDataset(league.slug);
    const standings = await getStandings(league.slug, dataset);
    if (!standings) return res.status(404).json({ error: `No hay tabla de ${league.name}` });
    res.json({ source: dataset.source, resultsUntil: dataset.resultsUntil, ...standings });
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
      resultsUntil: dataset.resultsUntil,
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

/** Por qué el modelo ve así el partido, últimos cruces y bajas. */
apiRouter.get("/leagues/:slug/fixtures/:fixtureId/preview", async (req, res, next) => {
  try {
    const { slug, fixtureId } = req.params;
    if (!getLeagueBySlug(slug)) return res.status(404).json({ error: `Liga "${slug}" no encontrada` });
    const found = await getFixtureWithTeams(slug, Number(fixtureId));
    if (!found) return res.status(404).json({ error: "Ese partido no está entre los próximos" });

    const { dataset, fixture } = found;
    const statsOf = ({ id, name }: { id: number; name: string }) => safeTeamStats(id, name, slug, dataset.statsByTeamId);
    const prediction = predictMatch(fixture, statsOf(fixture.homeTeam), statsOf(fixture.awayTeam), dataset.averages, dataset.source);
    res.json(await buildPreview(dataset, fixture, prediction));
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
      resultsUntil: dataset.resultsUntil,
      predictions,
    });
  } catch (err) {
    next(err);
  }
});

/** Predice un cruce hipotético entre dos equipos de la misma competición. */
apiRouter.get("/leagues/:slug/simulate", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });

    const homeId = Number(req.query.home);
    const awayId = Number(req.query.away);
    if (!Number.isInteger(homeId) || !Number.isInteger(awayId) || homeId === awayId) {
      return res.status(400).json({ error: "Elegí dos equipos distintos" });
    }

    const dataset = await getLeagueDataset(league.slug);
    const homeTeam = dataset.teams.find((t) => t.id === homeId);
    const awayTeam = dataset.teams.find((t) => t.id === awayId);
    if (!homeTeam || !awayTeam) {
      return res.status(404).json({ error: "Alguno de los equipos no está en esta competición" });
    }

    const fixture = { id: 0, leagueSlug: league.slug, date: "", homeTeam, awayTeam };
    const homeStats = safeTeamStats(homeId, homeTeam.name, league.slug, dataset.statsByTeamId);
    const awayStats = safeTeamStats(awayId, awayTeam.name, league.slug, dataset.statsByTeamId);
    res.json({ fixture, prediction: predictMatch(fixture, homeStats, awayStats, dataset.averages, dataset.source) });
  } catch (err) {
    next(err);
  }
});

const RECENT_RESULTS = 60;

/**
 * Partidos jugados junto con lo que el modelo decía antes de cada uno. Trae los
 * más recientes, o solo los pedidos con `?ids=1,2` (los usa Mi Prode).
 */
apiRouter.get("/leagues/:slug/results", async (req, res, next) => {
  try {
    const league = getLeagueBySlug(req.params.slug);
    if (!league) return res.status(404).json({ error: `Liga "${req.params.slug}" no encontrada` });

    const dataset = await getLeagueDataset(league.slug);
    const evaluations = getEvaluations(league.slug, dataset);
    const ids = typeof req.query.ids === "string" ? new Set(req.query.ids.split(",").map(Number)) : null;
    res.json({
      league,
      source: dataset.source,
      resultsUntil: dataset.resultsUntil,
      accuracy: summarize(evaluations),
      results: ids
        ? evaluations.filter((e) => ids.has(e.match.id))
        : evaluations.slice(-RECENT_RESULTS).reverse(),
    });
  } catch (err) {
    next(err);
  }
});
