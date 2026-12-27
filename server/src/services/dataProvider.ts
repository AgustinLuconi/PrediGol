import { LEAGUES, getLeagueBySlug } from "../config/leagues";
import { DataSource, Fixture, LeagueAverages, MatchEvaluation, PlayedMatch, Team, TeamStats } from "../types";
import { fetchLeagueStandingsStats, fetchUpcomingFixtures, isLiveModeAvailable } from "./apiFootballClient";
import { DomesticLeague, withDomesticForm } from "./domesticForm";
import { coversFootballData, fetchFootballData, fetchPointAdjustments } from "./footballDataClient";
import { computeHistoricalDataset, datasetFromMatches, hasSufficientHistoricalData } from "./historicalDataProvider";
import { evaluateModel } from "./modelEvaluation";
import { SeasonData, coversOpenFootball, fetchOpenFootball } from "./openFootballClient";
import { Standings, buildStandings, hasStandings } from "./standings";
import { NEWCOMER } from "./teamStrength";
import { withXg } from "./premierExtras";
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
  /** Partidos ya jugados, del más viejo al más reciente. */
  played?: PlayedMatch[];
  /** Fecha del último resultado cargado. */
  resultsUntil?: string;
  /** En copas europeas: partidos de las ligas de los participantes. */
  domestic?: DomesticLeague[];
  /** Equipos y partidos que cuentan para la tabla. */
  regular?: SeasonData["regular"];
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

const emptyStats = (teamId: number, teamName: string, leagueSlug: string): TeamStats => ({
  teamId,
  teamName,
  leagueSlug,
  homeMatchesPlayed: 0,
  awayMatchesPlayed: 0,
  goalsScoredHome: 0,
  goalsConcededHome: 0,
  goalsScoredAway: 0,
  goalsConcededAway: 0,
  form: [],
});

/** Próximos partidos que se muestran por competición. */
const MAX_FIXTURES = 20;

function datasetFromSeason(leagueSlug: string, source: DataSource, season: SeasonData): LeagueDataset {
  const now = Date.now();
  let computed = datasetFromMatches(leagueSlug, season.played, now);
  if (season.domestic) computed = withDomesticForm(computed, season.teams, season.domestic, now);
  const { statsByTeamId, averages, matchesUsed } = computed;
  if (getLeagueBySlug(leagueSlug)?.tier === "liga") {
    // Un ascendido que todavía no debutó no es un equipo promedio.
    for (const { id, name } of season.teams) {
      if (!statsByTeamId.has(id)) statsByTeamId.set(id, { ...emptyStats(id, name, leagueSlug), strength: NEWCOMER });
    }
  }
  return {
    teams: season.teams,
    fixtures: season.fixtures.slice(0, MAX_FIXTURES),
    statsByTeamId,
    averages,
    source,
    historicalMatchesUsed: matchesUsed,
    played: season.played,
    domestic: season.domestic,
    regular: season.regular,
    resultsUntil: season.played[season.played.length - 1]?.date,
  };
}

/**
 * Últimos datos buenos de cada fuente. Si una actualización falla se siguen
 * usando: pasar a otra fuente cambiaría los ids de los partidos y Mi Prode
 * perdería sus pronósticos.
 */
const lastGood = new Map<string, LeagueDataset>();

/** Un proveedor caído no debe romper la app: se avisa y se prueba con el siguiente. */
function trySeason(
  leagueSlug: string,
  source: DataSource,
  load: (slug: string) => Promise<SeasonData | null>
): Promise<LeagueDataset | null> {
  const key = `${source}:${leagueSlug}`;
  return getOrFetch(key, CACHE_TTL_MS, async () => {
    try {
      const season = await load(leagueSlug);
      if (!season || season.played.length === 0) return null;
      season.played = await withXg(leagueSlug, season.played);
      const dataset = datasetFromSeason(leagueSlug, source, season);
      lastGood.set(key, dataset);
      return dataset;
    } catch (err) {
      const previous = lastGood.get(key) ?? null;
      console.warn(
        `[dataProvider] ${source} no respondió para "${leagueSlug}": ${(err as Error).message}` +
          (previous ? ". Se siguen usando los últimos datos." : "")
      );
      return previous;
    }
  });
}

const evaluationCache = new WeakMap<LeagueDataset, MatchEvaluation[]>();

/** Lo que el modelo habría dicho antes de cada partido ya jugado. */
export function getEvaluations(leagueSlug: string, dataset: LeagueDataset): MatchEvaluation[] {
  let evaluations = evaluationCache.get(dataset);
  if (!evaluations) {
    // En una copa los equipos juegan poco: se pide menos historia previa.
    // Con los datos de su liga alcanza un partido.
    const minPrevious = getLeagueBySlug(leagueSlug)?.tier === "liga" ? 5 : dataset.domestic ? 1 : 3;
    evaluations = evaluateModel(leagueSlug, dataset.played ?? [], dataset.source, minPrevious, dataset.domestic);
    evaluationCache.set(dataset, evaluations);
  }
  return evaluations;
}

const standingsCache = new WeakMap<LeagueDataset, { adjusted: boolean; standings: Standings | null }>();
/** La tabla no espera más que esto por las sanciones: si tardan, entran en la próxima consulta. */
const ADJUSTMENTS_WAIT_MS = 4000;

/** Tabla y proyección; null si la competición no se juega todos contra todos o faltan datos. */
export async function getStandings(leagueSlug: string, dataset: LeagueDataset): Promise<Standings | null> {
  if (!hasStandings(leagueSlug) || !dataset.regular) return null;
  const known = standingsCache.get(dataset);
  if (known?.adjusted) return known.standings;

  const late = new Promise<null>((resolve) => setTimeout(resolve, ADJUSTMENTS_WAIT_MS, null).unref());
  const adjustments =
    dataset.source === "football-data" ? await Promise.race([fetchPointAdjustments(leagueSlug), late]) : null;
  if (known && !adjustments) return known.standings;

  const { teams, played } = dataset.regular;
  const standings = buildStandings({
    leagueSlug,
    teams,
    played,
    statsByTeamId: dataset.statsByTeamId,
    averages: dataset.averages,
    adjustments: adjustments ?? undefined,
  });
  standingsCache.set(dataset, { adjusted: Boolean(adjustments), standings });
  return standings;
}

/** Los datos de ejemplo no se mezclan con los reales: hay que pedirlos con SHOW_DEMO=true. */
const showDemo = () => process.env.SHOW_DEMO === "true";

/** Competiciones que se ofrecen: las que alguna fuente configurada cubre con datos reales. */
export function availableLeagues() {
  return LEAGUES.filter(
    ({ slug }) => showDemo() || isLiveModeAvailable() || coversFootballData(slug) || coversOpenFootball(slug)
  );
}

export class NoDataError extends Error {}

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
  const real =
    (await trySeason(leagueSlug, "football-data", fetchFootballData)) ??
    (await trySeason(leagueSlug, "openfootball", fetchOpenFootball));
  if (real) return real;
  if (showDemo()) return demoDataset(leagueSlug);
  throw new NoDataError(`Todavía no hay datos de ${league.name}`);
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
