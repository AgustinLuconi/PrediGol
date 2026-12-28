import axios from "axios";
import { Fixture, PlayedMatch, Team } from "../types";
import { getOrFetch } from "./cache";
import { DomesticLeague, LeagueKey } from "./domesticForm";
import { SeasonData } from "./openFootballClient";
import { premierResults } from "./premierExtras";
import { rememberResults, storedSeason } from "./seasonStore";
import { displayName } from "./teamNames";

/**
 * football-data.org (https://www.football-data.org): plan gratuito con clave,
 * 10 pedidos por minuto. Un solo pedido por competición trae calendario,
 * resultados y escudos de toda la temporada.
 */
const BASE_URL = process.env.FOOTBALL_DATA_URL || "https://api.football-data.org/v4";
const MAX_PER_MINUTE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Con menos partidos que esto, la temporada recién empieza. */
const EARLY_SEASON_MATCHES = 60;

const CODES: Record<string, string> = {
  "premier-league": "PL",
  "la-liga": "PD",
  "serie-a": "SA",
  bundesliga: "BL1",
  "ligue-1": "FL1",
  eredivisie: "DED",
  "primeira-liga": "PPL",
  championship: "ELC",
  brasileirao: "BSA",
  "champions-league": "CL",
  mundial: "WC",
};

/** Ligas del plan gratuito que aportan equipos a la Champions. */
const DOMESTIC: Record<LeagueKey, string> = {
  ENG: "PL",
  ESP: "PD",
  ITA: "SA",
  GER: "BL1",
  FRA: "FL1",
  POR: "PPL",
  NED: "DED",
};

const CACHE_TTL_MS = (Number(process.env.CACHE_TTL_MINUTES) || 30) * 60 * 1000;

const apiKey = () => process.env.FOOTBALL_DATA_KEY?.trim();
export const isFootballDataAvailable = () => Boolean(apiKey());

export const coversFootballData = (slug: string) => isFootballDataAvailable() && slug in CODES;

/**
 * Los escudos son marcas de cada club: football-data.org aclara que para
 * publicarlos hace falta su permiso. SHOW_TEAM_LOGOS=false usa escudos neutros.
 */
const showLogos = () => process.env.SHOW_TEAM_LOGOS !== "false";

interface ApiTeam {
  id: number | null;
  name: string | null;
  shortName?: string | null;
  crest?: string | null;
}

type Goals = { home: number | null; away: number | null };

export interface ApiMatch {
  id: number;
  utcDate: string;
  status: string;
  matchday?: number | null;
  /** REGULAR_SEASON, PLAYOFFS... */
  stage?: string;
  venue?: string | null;
  season?: { startDate?: string };
  homeTeam: ApiTeam;
  awayTeam: ApiTeam;
  score: {
    duration?: string;
    fullTime: Goals;
    regularTime?: Goals;
    extraTime?: Goals;
    penalties?: Goals;
  };
}

let sent: number[] = [];

/** Espera lo necesario para no pasar de 10 pedidos por minuto. */
async function takeTurn(): Promise<void> {
  for (;;) {
    const now = Date.now();
    sent = sent.filter((t) => now - t < 60_000);
    if (sent.length < MAX_PER_MINUTE) {
      sent.push(now);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 60_050 - (now - sent[0])));
  }
}

async function fetchMatches(code: string, season?: number): Promise<ApiMatch[]> {
  await takeTurn();
  const { data } = await axios.get<{ matches?: ApiMatch[] }>(`${BASE_URL}/competitions/${code}/matches`, {
    timeout: 15_000,
    headers: { "X-Auth-Token": apiKey() },
    params: season ? { season } : undefined,
  });
  return data.matches ?? [];
}

const UPCOMING = new Set(["SCHEDULED", "TIMED"]);

export function parseMatches(slug: string, current: ApiMatch[], previous: ApiMatch[], now: Date): SeasonData {
  const makeTeam = (t: ApiTeam): Team => {
    const name = displayName(t.name ?? "");
    return { id: t.id!, name, shortName: t.shortName ?? name, logo: (showLogos() && t.crest) || undefined, leagueSlug: slug };
  };
  const teams = new Map<number, Team>();
  const fixtures: Fixture[] = [];
  const regular = { teams: new Map<number, Team>(), played: [] as PlayedMatch[] };
  const played: PlayedMatch[] = [];

  const read = (m: ApiMatch, isCurrent: boolean) => {
    // En las copas hay llaves sin equipos definidos todavía.
    if (!m.homeTeam?.id || !m.awayTeam?.id) return;
    const homeTeam = makeTeam(m.homeTeam);
    const awayTeam = makeTeam(m.awayTeam);
    const round = m.matchday ? `Fecha ${m.matchday}` : undefined;
    if (isCurrent) {
      teams.set(homeTeam.id, homeTeam);
      teams.set(awayTeam.id, awayTeam);
    }
    const isRegular = isCurrent && (!m.stage || m.stage === "REGULAR_SEASON");
    if (isRegular) {
      regular.teams.set(homeTeam.id, homeTeam);
      regular.teams.set(awayTeam.id, awayTeam);
    }
    // El modelo estima 90 minutos: si hubo alargue se usa el resultado reglamentario.
    const ninety = m.score.regularTime ?? m.score.fullTime;
    if (m.status === "FINISHED" && ninety.home !== null && ninety.away !== null) {
      const { penalties, extraTime } = m.score;
      let extra: string | undefined;
      if (m.score.duration === "PENALTY_SHOOTOUT" && penalties) extra = `${penalties.home}-${penalties.away} en penales`;
      else if (m.score.duration === "EXTRA_TIME" && extraTime) {
        extra = `${ninety.home + (extraTime.home ?? 0)}-${ninety.away + (extraTime.away ?? 0)} en el alargue`;
      }
      const match = { id: m.id, date: m.utcDate, round, homeTeam, awayTeam, homeGoals: ninety.home, awayGoals: ninety.away, extra };
      played.push(match);
      if (isRegular) regular.played.push(match);
    } else if (isRegular && m.status === "AWARDED" && ninety.home !== null && ninety.away !== null) {
      // Resuelto en un escritorio: vale para la tabla, pero no dice nada del juego.
      regular.played.push({ id: m.id, date: m.utcDate, round, homeTeam, awayTeam, homeGoals: ninety.home, awayGoals: ninety.away });
    } else if (isCurrent && UPCOMING.has(m.status) && Date.parse(m.utcDate) > now.getTime()) {
      fixtures.push({
        id: m.id,
        leagueSlug: slug,
        date: m.utcDate,
        homeTeam,
        awayTeam,
        round,
        venue: m.venue ?? undefined,
        // SCHEDULED: hay fecha pero la hora no está confirmada.
        timeTbd: m.status === "SCHEDULED",
      });
    }
  };
  previous.forEach((m) => read(m, false));
  current.forEach((m) => read(m, true));

  const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);
  return {
    teams: [...teams.values()],
    fixtures: fixtures.sort(byDate),
    played: played.sort(byDate),
    regular: { teams: [...regular.teams.values()], played: regular.played.sort(byDate) },
  };
}

/** Lo que usa el modelo de una temporada terminada. */
const compact = (matches: ApiMatch[]): ApiMatch[] =>
  matches
    .filter((m) => m.status === "FINISHED")
    .map(({ id, utcDate, status, matchday, homeTeam, awayTeam, score }) => ({
      id,
      utcDate,
      status,
      matchday,
      homeTeam: { id: homeTeam.id, name: homeTeam.name, shortName: homeTeam.shortName },
      awayTeam: { id: awayTeam.id, name: awayTeam.name, shortName: awayTeam.shortName },
      score,
    }));

type KnownResult = Pick<ApiMatch, "utcDate" | "score">;

/** Estados en los que un resultado guardado deja de valer. */
const VOIDED = new Set(["POSTPONED", "CANCELLED", "SUSPENDED", "AWARDED"]);
/** Un partido con alargue y penales ya terminó para entonces. */
const SURELY_OVER_MS = 3 * 60 * 60 * 1000;

/**
 * El plan gratuito a veces entrega una copia vieja: partidos terminados vuelven
 * a figurar como pendientes. Un resultado que ya se vio se mantiene, salvo que
 * la fuente lo anule o reprograme el partido.
 */
export function restoreResults(matches: ApiMatch[], known: Record<string, KnownResult>, now: number): ApiMatch[] {
  return matches.map((m) => {
    const result = known[m.id];
    if (!result || m.status === "FINISHED" || VOIDED.has(m.status)) return m;
    const replayed = Date.parse(m.utcDate) > now && m.utcDate !== result.utcDate;
    return replayed ? m : { ...m, status: "FINISHED", utcDate: result.utcDate, score: result.score };
  });
}

/** Temporada en curso, con los resultados que la fuente todavía no cargó o perdió. */
async function fetchCurrent(code: string): Promise<ApiMatch[]> {
  let matches = await fetchMatches(code);
  const startYear = matches[0]?.season?.startDate?.slice(0, 4);
  if (!startYear) return matches;
  const now = Date.now();
  const finished = Object.fromEntries(
    matches.filter((m) => m.status === "FINISHED").map(({ id, utcDate, score }) => [id, { utcDate, score }])
  );
  matches = restoreResults(matches, await rememberResults<KnownResult>(`${code}:${startYear}`, finished), now);

  const isMissing = (m: ApiMatch) =>
    m.status !== "FINISHED" && !VOIDED.has(m.status) && now - Date.parse(m.utcDate) > SURELY_OVER_MS;
  if (code !== CODES["premier-league"] || !matches.some(isMissing)) return matches;
  const resultOf = await premierResults(Number(startYear));
  return matches.map((m) => {
    const goals = isMissing(m) && resultOf(displayName(m.homeTeam?.name ?? ""), displayName(m.awayTeam?.name ?? ""));
    return goals ? { ...m, status: "FINISHED", score: { duration: "REGULAR", fullTime: goals } } : m;
  });
}

/**
 * Temporada actual y la anterior. En las ligas la anterior va siempre: sin ella
 * el modelo acertaba menos aun con media temporada jugada. En las copas, y en
 * las ligas que solo aportan equipos a la Champions, suma poco y se pide solo
 * al principio (`onlyEarly`).
 */
async function fetchSeasons(code: string, onlyEarly: boolean): Promise<{ current: ApiMatch[]; previous: ApiMatch[] }> {
  // La clave es por liga: la Champions y la pantalla de esa liga comparten el mismo pedido.
  const current = await getOrFetch(`football-data-current:${code}`, CACHE_TTL_MS, () => fetchCurrent(code));
  const startYear = Number(current[0]?.season?.startDate?.slice(0, 4));
  const isEarly = current.filter((m) => m.status === "FINISHED").length < EARLY_SEASON_MATCHES;
  if (!startYear || code === CODES.mundial || (onlyEarly && !isEarly)) return { current, previous: [] };
  // Si falla se sigue sin ella y se vuelve a probar en unos minutos.
  const key = `football-data:${code}:${startYear - 1}`;
  const previous = await getOrFetch(key, DAY_MS, () =>
    storedSeason(key, async () => compact(await fetchMatches(code, startYear - 1))).catch((err: Error) => {
      console.warn(`[football-data] ${code} sin la temporada anterior: ${err.message}`);
      return null;
    })
  );
  return { current, previous: previous ?? [] };
}

/**
 * Partidos de las ligas de los participantes. Si falta alguna devuelve
 * undefined: sus equipos pasarían por equipos de ligas menores y la predicción
 * saldría peor que sin este dato.
 */
async function fetchDomestic(cupTeams: Team[], now: Date): Promise<DomesticLeague[] | undefined> {
  try {
    const leagues = await Promise.all(
      (Object.keys(DOMESTIC) as LeagueKey[]).map(async (key) => {
        const { current, previous } = await fetchSeasons(DOMESTIC[key], true);
        return { key, played: parseMatches(key, current, previous, now).played };
      })
    );
    const known = new Set(leagues.flatMap((l) => l.played.flatMap((m) => [m.homeTeam.id, m.awayTeam.id])));
    const matched = cupTeams.filter((t) => known.has(t.id)).length;
    // Más de la mitad de los participantes viene de estas ligas; si no aparecen, los ids no coinciden.
    if (leagues.some((l) => l.played.length === 0) || matched < cupTeams.length / 3) {
      console.warn(`[football-data] Champions sin datos de ligas: ${matched} de ${cupTeams.length} equipos encontrados`);
      return undefined;
    }
    return leagues;
  } catch (err) {
    console.warn(`[football-data] Champions sin datos de ligas: ${(err as Error).message}`);
    return undefined;
  }
}

/** null si no hay clave o el plan gratuito no cubre la competición. */
export async function fetchFootballData(slug: string, now = new Date()): Promise<SeasonData | null> {
  const code = CODES[slug];
  if (!code || !isFootballDataAvailable()) return null;

  const { current, previous } = await fetchSeasons(code, slug === "champions-league");
  if (current.length === 0) return null;
  const season = parseMatches(slug, current, previous, now);
  if (slug === "champions-league") season.domestic = await fetchDomestic(season.teams, now);
  return season;
}

interface ApiStandings {
  standings?: { type?: string; table?: { team: ApiTeam; won: number; draw: number; points: number }[] }[];
}

/**
 * Puntos que la liga quitó o sumó a cada equipo por sanciones: la diferencia
 * entre los puntos oficiales y los ganados en la cancha. `null` si no se pudo
 * averiguar.
 */
export function fetchPointAdjustments(slug: string): Promise<Map<number, number> | null> {
  const code = CODES[slug];
  if (!code || !isFootballDataAvailable()) return Promise.resolve(null);
  return getOrFetch(`football-data-standings:${code}`, CACHE_TTL_MS, async () => {
    try {
      await takeTurn();
      const { data } = await axios.get<ApiStandings>(`${BASE_URL}/competitions/${code}/standings`, {
        timeout: 15_000,
        headers: { "X-Auth-Token": apiKey() },
      });
      const table = data.standings?.find((s) => s.type === "TOTAL")?.table ?? [];
      const found = new Map<number, number>();
      for (const { team, won, draw, points } of table) {
        const difference = points - (3 * won + draw);
        if (team.id && Number.isFinite(difference) && difference !== 0) found.set(team.id, difference);
      }
      return found;
    } catch (err) {
      console.warn(`[football-data] ${code} sin tabla oficial: ${(err as Error).message}`);
      return null;
    }
  });
}
