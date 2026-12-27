import axios from "axios";
import { Fixture, PlayedMatch, Team } from "../types";
import { DomesticLeague } from "./domesticForm";
import { displayName } from "./teamNames";

/**
 * openfootball (https://github.com/openfootball): calendario y resultados
 * reales, de dominio público y sin clave. Lo mantienen voluntarios, así que los
 * resultados pueden llegar con semanas de atraso; por eso cada dataset informa
 * hasta qué fecha tiene partidos cargados.
 */
const BASE_URL = process.env.OPENFOOTBALL_URL || "https://raw.githubusercontent.com/openfootball";

interface OpenLeague {
  /** Archivos a combinar, de la temporada actual hacia atrás. */
  files: (now: Date) => string[];
  timeZone: string;
}

/** Temporadas europeas: arrancan en julio y se nombran "2026-27". */
function europeanSeasons(now: Date): string[] {
  const start = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return [0, 1, 2].map((back) => `${start - back}-${String((start - back + 1) % 100).padStart(2, "0")}`);
}

const european = (code: string, timeZone: string): OpenLeague => ({
  files: (now) => europeanSeasons(now).map((season) => `football.json/master/${season}/${code}.json`),
  timeZone,
});

const OPEN_LEAGUES: Record<string, OpenLeague> = {
  "premier-league": european("en.1", "Europe/London"),
  "la-liga": european("es.1", "Europe/Madrid"),
  "serie-a": european("it.1", "Europe/Rome"),
  bundesliga: european("de.1", "Europe/Berlin"),
  "ligue-1": european("fr.1", "Europe/Paris"),
  eredivisie: european("nl.1", "Europe/Amsterdam"),
  "primeira-liga": european("pt.1", "Europe/Lisbon"),
  championship: european("en.2", "Europe/London"),
  brasileirao: {
    files: (now) => [0, 1].map((back) => `football.json/master/${now.getUTCFullYear() - back}/br.1.json`),
    timeZone: "America/Sao_Paulo",
  },
  mundial: { files: () => ["worldcup.json/master/2026/worldcup.json"], timeZone: "UTC" },
};

export const coversOpenFootball = (slug: string) => slug in OPEN_LEAGUES;

export interface OpenMatch {
  round?: string;
  date: string;
  time?: string;
  team1: string;
  team2: string;
  ground?: string;
  score?: { ft?: [number, number]; et?: [number, number]; p?: [number, number] };
}

export interface SeasonData {
  /** Equipos de la temporada actual. */
  teams: Team[];
  /** Partidos por jugar, del más próximo al más lejano. */
  fixtures: Fixture[];
  /** Partidos jugados, del más viejo al más reciente. */
  played: PlayedMatch[];
  /** Solo la temporada actual y sin repechajes: lo que cuenta para la tabla. */
  regular: { teams: Team[]; played: PlayedMatch[] };
  /** En copas europeas: partidos de las ligas de los participantes. */
  domestic?: DomesticLeague[];
}

/** Id numérico estable a partir de un texto (FNV-1a de 32 bits). */
export function stableId(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Diferencia en minutos entre la hora local de `timeZone` y UTC en ese instante. */
function zoneOffset(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(utcMs);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return (Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - utcMs) / 60000;
}

/** Acepta "15:00" (hora local de la liga) y "13:00 UTC-6" (formato del Mundial). */
export function kickoff(date: string, time: string | undefined, timeZone: string): { iso: string; timeTbd: boolean } {
  const match = time?.match(/^(\d{1,2}):(\d{2})(?:\s+UTC([+-]\d{1,2}))?/);
  // Sin hora confirmada se usa el mediodía UTC, que cae el mismo día en Europa y América.
  if (!match) return { iso: `${date}T12:00:00.000Z`, timeTbd: true };
  const asUtc = Date.parse(`${date}T${match[1].padStart(2, "0")}:${match[2]}:00.000Z`);
  const offset = match[3] ? Number(match[3]) * 60 : zoneOffset(asUtc, timeZone);
  return { iso: new Date(asUtc - offset * 60000).toISOString(), timeTbd: false };
}

function extraTime(score: NonNullable<OpenMatch["score"]>): string | undefined {
  if (score.p) return `${score.p[0]}-${score.p[1]} en penales`;
  if (score.et) return `${score.et[0]}-${score.et[1]} en el alargue`;
  return undefined;
}

const ROUNDS: [RegExp, string][] = [
  [/^Matchday (\d+)/, "Fecha $1"],
  [/^Round of (\d+)/, "Ronda de $1"],
  [/^Quarter-?finals?/i, "Cuartos de final"],
  [/^Semi-?finals?/i, "Semifinal"],
  [/^Match for third place/i, "Tercer puesto"],
];

function roundName(round?: string): string | undefined {
  const rule = ROUNDS.find(([pattern]) => round && pattern.test(round));
  return rule ? round!.replace(rule[0], rule[1]) : round;
}

/** `seasons` va de la temporada actual hacia atrás. */
export function parseSeasons(slug: string, seasons: OpenMatch[][], timeZone: string, now: Date): SeasonData {
  const makeTeam = (name: string): Team => {
    const shown = displayName(name);
    return { id: stableId(`${slug}|${shown}`), name: shown, shortName: shown, leagueSlug: slug };
  };
  const teams = new Map<number, Team>();
  const fixtures: Fixture[] = [];
  const regular: PlayedMatch[] = [];
  const played: PlayedMatch[] = [];

  seasons.forEach((matches, back) => {
    for (const m of matches) {
      if (!m.team1 || !m.team2 || !m.date) continue;
      const home = makeTeam(m.team1);
      const away = makeTeam(m.team2);
      const { iso, timeTbd } = kickoff(m.date, m.time, timeZone);
      const ft = m.score?.ft;
      // La fecha queda fuera del id: si el partido se reprograma, sigue siendo el mismo.
      const season = matches[0].date.slice(0, 4);
      const id = stableId(`${slug}|${season}|${slug === "mundial" ? m.round : ""}|${home.id}|${away.id}`);

      if (back === 0 && (ft || !/^(\d+[A-L]|[WL]\d+|N\.N\.)/.test(m.team1))) {
        teams.set(home.id, home);
        teams.set(away.id, away);
      }
      if (ft) {
        const match: PlayedMatch = {
          id,
          date: iso,
          round: roundName(m.round),
          homeTeam: home,
          awayTeam: away,
          homeGoals: ft[0],
          awayGoals: ft[1],
          extra: extraTime(m.score!),
        };
        played.push(match);
        if (back === 0) regular.push(match);
      } else if (back === 0 && Date.parse(iso) > now.getTime()) {
        fixtures.push({ id, leagueSlug: slug, date: iso, homeTeam: home, awayTeam: away, round: roundName(m.round), venue: m.ground, timeTbd });
      }
    }
  });

  const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);
  const current = [...teams.values()];
  return {
    teams: current,
    fixtures: fixtures.sort(byDate),
    played: played.sort(byDate),
    regular: { teams: current, played: regular.sort(byDate) },
  };
}

/** null si openfootball no cubre la competición. */
export async function fetchOpenFootball(slug: string, now = new Date()): Promise<SeasonData | null> {
  const league = OPEN_LEAGUES[slug];
  if (!league) return null;

  const seasons = await Promise.all(
    league.files(now).map(async (file) => {
      try {
        const { data } = await axios.get<{ matches?: OpenMatch[] }>(`${BASE_URL}/${file}`, { timeout: 10_000 });
        return Array.isArray(data?.matches) ? data.matches : [];
      } catch (err) {
        // Una temporada que todavía no se publicó no invalida a las demás.
        if (axios.isAxiosError(err) && err.response?.status === 404) return [];
        throw err;
      }
    })
  );
  // En el receso puede faltar el archivo de la temporada nueva: la "actual" es la primera que exista.
  const available = seasons.filter((s) => s.length > 0);
  return available.length > 0 ? parseSeasons(slug, available, league.timeZone, now) : null;
}
