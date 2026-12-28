import { Fixture, PlayedMatch, Team } from "../types";
import { getOrFetch } from "./cache";
import { storedSeason } from "./seasonStore";

/**
 * Calidad de las ocasiones (xG) y jugadores ausentes de la Premier League, de
 * FPL Core Insights: https://github.com/olbauday/FPL-Core-Insights. Su autor
 * permite usarlos en sitios web y pide un enlace, que está en el pie de la app.
 * Es un extra: si no responde, el modelo sigue solo con los goles.
 */
const LEAGUE = "premier-league";
const baseUrl = () =>
  process.env.PREMIER_EXTRAS_URL || "https://raw.githubusercontent.com/olbauday/FPL-Core-Insights/main/data";

const REFRESH_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const GAMEWEEKS = 38;
const BATCH = 10;

type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const lines: string[][] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  const endLine = () => {
    cells.push(cell);
    if (cells.length > 1) lines.push(cells);
    cells = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      cells.push(cell);
      cell = "";
    } else if (c === "\n") endLine();
    else if (c !== "\r") cell += c;
  }
  if (cell || cells.length) endLine();
  const [header = [], ...rows] = lines;
  return rows.map((r) => Object.fromEntries(header.map((name, i) => [name, r[i] ?? ""])));
}

async function fetchCsv(path: string): Promise<Row[]> {
  const res = await fetch(`${baseUrl()}/${path.split("/").map(encodeURIComponent).join("/")}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`${path}: respuesta ${res.status}`);
  return parseCsv(await res.text());
}

const seasonFolder = (startYear: number) => `${startYear}-${startYear + 1}`;
const seasonOf = (iso: string) => {
  const date = new Date(iso);
  return date.getUTCFullYear() - (date.getUTCMonth() < 6 ? 1 : 0);
};

/** La fuente abrevia algunos clubes: "Man City", "Spurs". */
const SHORT_NAMES: Record<string, string> = {
  "man city": "manchester city",
  "man utd": "manchester united",
  "nott'm forest": "nottingham forest",
  spurs: "tottenham",
  wolves: "wolverhampton",
};
const isTeam = (shortName: string, fullName: string) => {
  const short = shortName.toLowerCase();
  return fullName.toLowerCase().includes(SHORT_NAMES[short] ?? short);
};

const teamNames = async (startYear: number) =>
  new Map((await fetchCsv(`${seasonFolder(startYear)}/teams.csv`)).map((t) => [Number(t.code), t.name]));

interface MatchXg {
  home: string;
  away: string;
  xg: { home: number; away: number };
  gameweek: number;
  /** Falta en las temporadas guardadas antes de usar esta fuente para completar resultados. */
  goals?: { home: number; away: number };
}

const currentXg = (year: number) => getOrFetch(`xg:${LEAGUE}:${year}`, REFRESH_MS, () => loadSeasonXg(year));

async function loadSeasonXg(startYear: number): Promise<MatchXg[]> {
  const names = await teamNames(startYear);
  const found: MatchXg[] = [];
  for (let first = 1; first <= GAMEWEEKS; first += BATCH) {
    const weeks = Array.from({ length: Math.min(BATCH, GAMEWEEKS - first + 1) }, (_, i) => first + i);
    const rows = (
      await Promise.all(
        weeks.map((gw) => fetchCsv(`${seasonFolder(startYear)}/By Tournament/Premier League/GW${gw}/matches.csv`))
      )
    ).flat();
    const finished = rows.filter(
      (r) => r.finished.toLowerCase() === "true" && r.home_expected_goals_xg !== "" && r.away_expected_goals_xg !== ""
    );
    if (finished.length === 0) break;
    for (const r of finished) {
      const home = names.get(Number(r.home_team));
      const away = names.get(Number(r.away_team));
      const xg = { home: Number(r.home_expected_goals_xg), away: Number(r.away_expected_goals_xg) };
      const goals =
        r.home_score && r.away_score ? { home: Number(r.home_score), away: Number(r.away_score) } : undefined;
      if (home && away && Number.isFinite(xg.home) && Number.isFinite(xg.away)) {
        found.push({ home, away, xg, gameweek: Number(r.gameweek), goals });
      }
    }
  }
  return found;
}

/** Busca resultados de la temporada en curso, para completar los que falten en la fuente principal. */
export async function premierResults(startYear: number) {
  let matches: MatchXg[] = [];
  try {
    matches = await currentXg(startYear);
  } catch (err) {
    console.warn(`[premier] sin resultados de respaldo: ${(err as Error).message}`);
  }
  return (home: string, away: string) => matches.find((m) => isTeam(m.home, home) && isTeam(m.away, away))?.goals;
}

/** Suma el xG a los partidos que lo tengan. En una liga cada cruce se juega una vez por temporada en cada cancha. */
export async function withXg(leagueSlug: string, played: PlayedMatch[]): Promise<PlayedMatch[]> {
  if (leagueSlug !== LEAGUE || played.length === 0) return played;
  const current = seasonOf(played[played.length - 1].date);
  try {
    const seasons = new Map<number, MatchXg[]>();
    for (const year of new Set(played.map((m) => seasonOf(m.date)))) {
      const key = `xg:${LEAGUE}:${year}`;
      if (year === current) seasons.set(year, await currentXg(year));
      else if (year === current - 1) {
        seasons.set(year, await getOrFetch(key, DAY_MS, () => storedSeason(key, () => loadSeasonXg(year))));
      }
    }
    return played.map((match) => {
      const found = seasons
        .get(seasonOf(match.date))
        ?.find((x) => isTeam(x.home, match.homeTeam.name) && isTeam(x.away, match.awayTeam.name));
      return found ? { ...match, xg: found.xg } : match;
    });
  } catch (err) {
    console.warn(`[premier] sin xG: ${(err as Error).message}`);
    return played;
  }
}

export interface Absence {
  name: string;
  /** Texto para mostrar: "lesión muscular", "suspendido". */
  reason: string;
  /** Probabilidad de que juegue (0-100). Solo si está en duda. */
  chance?: number;
  goals: number;
  starts: number;
}

interface PlayerStatus extends Absence {
  team: string;
  /** Desde cuándo podría volver, en milisegundos. */
  backAt?: number;
  /** Titular habitual o goleador: alguien cuya ausencia se nota. */
  isKey: boolean;
}

const INJURIES: Record<string, string> = {
  knee: "lesión de rodilla",
  hamstring: "lesión en los isquiotibiales",
  ankle: "lesión de tobillo",
  thigh: "lesión de muslo",
  calf: "lesión de gemelo",
  groin: "lesión en la ingle",
  back: "lesión de espalda",
  foot: "lesión de pie",
  muscular: "lesión muscular",
  hip: "lesión de cadera",
  achilles: "lesión en el tendón de Aquiles",
  shoulder: "lesión de hombro",
  head: "golpe en la cabeza",
  concussion: "conmoción cerebral",
  illness: "enfermedad",
  knock: "golpe",
};

export function describeAbsence(status: string, news: string): string {
  if (status === "s") return "suspendido";
  if (/ineligible|parent club/i.test(news)) return "no puede jugar contra su club";
  if (/match fitness/i.test(news)) return "falto de ritmo";
  return INJURIES[news.split(/[\s-]/)[0].toLowerCase()] ?? (status === "n" ? "no habilitado" : "lesión");
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Expected back 29 Dec" → esa fecha, en el año que quede más cerca de `now`. */
export function returnDate(news: string, now: number): number | undefined {
  const found = news.match(/(?:back|until) (\d{1,2}) ([a-z]{3})/i);
  const month = found ? MONTHS.indexOf(found[2].toLowerCase()) : -1;
  if (!found || month < 0) return undefined;
  const year = new Date(now).getUTCFullYear();
  return [year - 1, year, year + 1]
    .map((y) => Date.UTC(y, month, Number(found[1])))
    .sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
}

interface Snapshot {
  /** Última fecha que incluye. */
  gameweek: number;
  stats: Row[];
  /** Nombre del equipo en la fuente, por id de jugador. */
  teamOf: Map<string, string>;
}

/** La foto más reciente de todos los jugadores; null si todavía no hay ninguna. */
const latestSnapshot = (startYear: number) =>
  getOrFetch(`jugadores:${LEAGUE}:${startYear}`, REFRESH_MS, async (): Promise<Snapshot | null> => {
    const played = Math.max(0, ...(await currentXg(startYear)).map((m) => m.gameweek));
    // La foto de la fecha en curso puede no estar todavía: vale la anterior.
    for (const gameweek of [played + 1, played, played - 1].filter((n) => n >= 1 && n <= GAMEWEEKS)) {
      const folder = `${seasonFolder(startYear)}/By Gameweek/GW${gameweek}`;
      const stats = await fetchCsv(`${folder}/playerstats.csv`);
      if (stats.length === 0) continue;
      const [players, names] = await Promise.all([fetchCsv(`${folder}/players.csv`), teamNames(startYear)]);
      const teamOf = new Map(players.map((p) => [p.player_id, names.get(Number(p.team_code)) ?? ""]));
      return { gameweek, stats, teamOf };
    }
    return null;
  });

function statusesFrom({ stats, teamOf }: Snapshot): PlayerStatus[] {
  const teamMatches = new Map<string, number>();
  for (const s of stats) {
    const team = teamOf.get(s.id) ?? "";
    teamMatches.set(team, Math.max(teamMatches.get(team) ?? 0, Number(s.starts)));
  }
  return stats
    .filter((s) => ["i", "d", "s", "n"].includes(s.status) && teamOf.get(s.id))
    .map((s) => {
      const team = teamOf.get(s.id)!;
      const chance = Number(s.chance_of_playing_next_round);
      return {
        team,
        name: s.web_name,
        reason: describeAbsence(s.status, s.news),
        chance: s.status === "d" && chance > 0 ? chance : undefined,
        backAt: returnDate(s.news, Date.now()),
        goals: Number(s.goals_scored),
        starts: Number(s.starts),
        isKey: Number(s.starts) >= teamMatches.get(team)! / 2 || Number(s.goals_scored) >= 3,
      };
    });
}

export interface Scorer {
  id: number;
  name: string;
  team: Team;
  goals: number;
  /** Goles que valían sus ocasiones. */
  xg: number;
  assists: number;
  minutes: number;
  /** Es el primero en la lista para patear penales. */
  penalties: boolean;
}

/** Con menos que esto en todo, un jugador no aparece en ninguna de las listas. */
const isNotable = (s: Scorer) => s.goals > 0 || s.xg >= 2 || s.assists >= 2;

/** Goleadores de la Premier, del que más hizo al que menos. `null` si no hay datos. */
export async function getScorers(
  leagueSlug: string,
  teams: Team[],
  seasonDate: string
): Promise<{ gameweek: number; players: Scorer[] } | null> {
  if (leagueSlug !== LEAGUE) return null;
  const snapshot = await latestSnapshot(seasonOf(seasonDate));
  if (!snapshot) return null;
  const players = snapshot.stats.flatMap((s): Scorer[] => {
    const shortName = snapshot.teamOf.get(s.id);
    const team = shortName && teams.find((t) => isTeam(shortName, t.name));
    // "u": ya no está en la liga.
    if (!team || s.status === "u") return [];
    return [
      {
        id: Number(s.id),
        name: s.web_name,
        team,
        goals: Number(s.goals_scored) || 0,
        xg: Number(s.expected_goals) || 0,
        assists: Number(s.assists) || 0,
        minutes: Number(s.minutes) || 0,
        penalties: Number(s.penalties_order) === 1,
      },
    ];
  });
  return {
    gameweek: snapshot.gameweek,
    players: players.filter(isNotable).sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.xg - a.xg),
  };
}

const SOON_MS = 7 * DAY_MS;

/**
 * Titulares y goleadores que se pierden el partido o están en duda. Un parte
 * médico vale para lo inmediato: en partidos lejanos solo cuenta quien ya tiene
 * fecha de vuelta posterior. `null` si no hay datos de esa competición.
 */
export async function getAbsences(
  fixture: Fixture,
  isNext: { home: boolean; away: boolean }
): Promise<{ home: Absence[]; away: Absence[] } | null> {
  if (fixture.leagueSlug !== LEAGUE) return null;
  const year = seasonOf(fixture.date);
  let snapshot: Snapshot | null;
  try {
    snapshot = await latestSnapshot(year);
  } catch (err) {
    console.warn(`[premier] sin bajas: ${(err as Error).message}`);
    return null;
  }
  if (!snapshot) return null;
  const statuses = statusesFrom(snapshot);
  const kickoff = Date.parse(fixture.date);
  const soon = kickoff - Date.now() < SOON_MS;
  const missing = (teamName: string, next: boolean) =>
    statuses
      .filter((p) => p.isKey && isTeam(p.team, teamName))
      .filter((p) => (p.backAt ? kickoff < p.backAt : soon && (p.chance === undefined || next)))
      .sort((a, b) => (a.chance ?? 0) - (b.chance ?? 0) || b.starts - a.starts)
      .map(({ name, reason, chance, goals, starts }) => ({ name, reason, chance, goals, starts }));
  return { home: missing(fixture.homeTeam.name, isNext.home), away: missing(fixture.awayTeam.name, isNext.away) };
}
