import { Fixture, PlayedMatch, PredictionResult, TeamStats } from "../types";
import { Absence, Scorer, getAbsences, getScorers } from "./premierExtras";
import type { LeagueDataset } from "./dataProvider";

/**
 * Previa de un partido, armada con reglas a partir de los mismos datos que usa
 * el modelo. Cada frase sale de una cuenta: no hay nada que inventar.
 */
export interface Preview {
  headline: string;
  summary: string;
  /** Dos listas: a favor del favorito y en contra, o una por equipo si está parejo. */
  points: { title: string; items: string[] }[];
  /** Últimos cruces, del más reciente al más viejo. */
  meetings: PlayedMatch[];
  /** `null` si no hay datos de esa competición. */
  absences: { home: Absence[]; away: Absence[] } | null;
  /** El máximo goleador de cada equipo. `null` si no hay datos de esa competición. */
  scorers: { home?: Scorer; away?: Scorer } | null;
}

/** Con menos ventaja que esto, el partido se cuenta como parejo. */
const EVEN_MARGIN = 0.1;
const MAX_ITEMS = 4;
const RECENT_XG = 12;
/** Diferencia entre goles y ocasiones, en esos partidos, a partir de la cual vale la pena contarla. */
const NOTABLE_XG_GAP = 4;

const decimal = (n: number) => n.toFixed(1).replace(".", ",");
const ordinal = (n: number, noun: string) => (n === 1 ? noun : `${n}.${noun.startsWith("mejor ataque") ? "º" : "ª"} ${noun}`);

interface Side {
  id: number;
  name: string;
  atHome: boolean;
}

interface Points {
  good: string[];
  bad: string[];
}

function rankOf(stats: Map<number, TeamStats>, teamIds: Set<number>, id: number, value: (s: TeamStats) => number) {
  const own = stats.get(id);
  const all = [...teamIds].map((t) => stats.get(t)).filter((s): s is TeamStats => Boolean(s?.strength));
  if (!own?.strength || all.length < 8) return null;
  return { position: all.filter((s) => value(s) < value(own)).length + 1, total: all.length };
}

/** Lo destacable de un equipo, de lo más a lo menos importante. */
export function teamPoints(side: Side, dataset: Pick<LeagueDataset, "statsByTeamId" | "teams" | "played">): Points {
  const good: string[] = [];
  const bad: string[] = [];
  const ids = new Set(dataset.teams.map((t) => t.id));
  const { name, id } = side;

  const attack = rankOf(dataset.statsByTeamId, ids, id, (s) => -s.strength!.attack);
  const defense = rankOf(dataset.statsByTeamId, ids, id, (s) => s.strength!.defense);
  const place = (rank: { position: number; total: number } | null, noun: string) => {
    if (!rank) return;
    const quarter = Math.max(2, Math.floor(rank.total / 4));
    const fromLast = rank.total - rank.position + 1;
    const article = noun === "ataque" ? "el" : "la";
    if (rank.position <= quarter) good.push(`${name} tiene ${article} ${ordinal(rank.position, `mejor ${noun}`)} de la competición.`);
    else if (fromLast <= quarter) {
      const worst = noun === "ataque" ? "ataque más flojo" : "defensa más floja";
      const order = fromLast === 1 ? worst : `${fromLast}.${noun === "ataque" ? "º" : "ª"} ${worst}`;
      bad.push(`${name} tiene ${article} ${order} de la competición.`);
    }
  };
  place(attack, "ataque");
  place(defense, "defensa");

  const own = (dataset.played ?? []).filter((m) => m.homeTeam.id === id || m.awayTeam.id === id);
  const venue = own.filter((m) => (m.homeTeam.id === id) === side.atHome).slice(-5);
  const where = side.atHome ? "de local" : "de visitante";
  if (venue.length === 5) {
    const goals = (m: PlayedMatch) => (m.homeTeam.id === id ? m.homeGoals - m.awayGoals : m.awayGoals - m.homeGoals);
    const wins = venue.filter((m) => goals(m) > 0).length;
    const losses = venue.filter((m) => goals(m) < 0).length;
    if (wins === 5) good.push(`${name} ganó sus últimos 5 partidos ${where}.`);
    else if (wins === 4) good.push(`${name} ganó 4 de sus últimos 5 partidos ${where}.`);
    else if (losses === 0) good.push(`${name} no perdió en sus últimos 5 partidos ${where}.`);
    if (losses === 5) bad.push(`${name} perdió sus últimos 5 partidos ${where}.`);
    else if (losses === 4) bad.push(`${name} perdió 4 de sus últimos 5 partidos ${where}.`);
    else if (wins === 0) bad.push(`${name} no ganó en sus últimos 5 partidos ${where}.`);
  }

  const measured = own.filter((m) => m.xg).slice(-RECENT_XG);
  if (measured.length === RECENT_XG) {
    let goals = 0;
    let chances = 0;
    for (const m of measured) {
      const home = m.homeTeam.id === id;
      goals += home ? m.homeGoals : m.awayGoals;
      chances += home ? m.xg!.home : m.xg!.away;
    }
    const span = `En sus últimos ${RECENT_XG} partidos, ${name} hizo ${goals} ${goals === 1 ? "gol" : "goles"} con ocasiones que valían ${decimal(chances)}`;
    if (goals - chances >= NOTABLE_XG_GAP) bad.push(`${span}: esa puntería suele no durar.`);
    else if (chances - goals >= NOTABLE_XG_GAP) good.push(`${span}: genera más de lo que convierte.`);
  }
  return { good, bad };
}

function describeAbsences(absences: Absence[], team: string): string | null {
  const out = absences.filter((a) => a.chance === undefined).slice(0, 3);
  if (out.length === 0) return null;
  const names = out.map((a) => a.name);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
  return `${team} no contaría con ${list}.`;
}

export async function buildPreview(dataset: LeagueDataset, fixture: Fixture, prediction: PredictionResult): Promise<Preview> {
  const { homeWin, awayWin } = prediction.probabilities;
  const side = (atHome: boolean): Side => {
    const team = atHome ? fixture.homeTeam : fixture.awayTeam;
    return { id: team.id, name: team.name, atHome };
  };
  const home = side(true);
  const away = side(false);

  const isNext = (id: number) =>
    dataset.fixtures.find((f) => f.homeTeam.id === id || f.awayTeam.id === id)?.id === fixture.id;
  const absences = await getAbsences(fixture, {
    home: isNext(home.id),
    away: isNext(away.id),
  });

  const scorers = await getScorers(fixture.leagueSlug, [fixture.homeTeam, fixture.awayTeam], fixture.date).catch(() => null);
  const topOf = (id: number) => scorers?.players.find((p) => p.team.id === id && p.goals > 0);

  const points = { home: teamPoints(home, dataset), away: teamPoints(away, dataset) };
  const missing = {
    home: absences && describeAbsences(absences.home, home.name),
    away: absences && describeAbsences(absences.away, away.name),
  };
  const summary = `El modelo espera ${decimal(prediction.homeExpectedGoals)} goles de ${home.name} y ${decimal(prediction.awayExpectedGoals)} de ${away.name}.`;
  const venueEdge = dataset.averages.avgGoalsHome - dataset.averages.avgGoalsAway;
  const homeEdge =
    venueEdge >= 0.1 ? `${home.name} juega de local, que en esta competición vale unos ${decimal(venueEdge)} goles por partido.` : null;
  const items = (...parts: (string | null)[]) => parts.filter((p): p is string => Boolean(p)).slice(0, MAX_ITEMS);

  const base = { meetings: lastMeetings(dataset.played ?? [], home.id, away.id), absences, summary, scorers: scorers && { home: topOf(home.id), away: topOf(away.id) } };
  if (Math.abs(homeWin - awayWin) < EVEN_MARGIN) {
    return {
      ...base,
      headline: "Partido parejo",
      points: [
        { title: `A favor de ${home.name}`, items: items(...points.home.good, missing.away, ...points.away.bad, homeEdge) },
        { title: `A favor de ${away.name}`, items: items(...points.away.good, missing.home, ...points.home.bad) },
      ].filter((p) => p.items.length > 0),
    };
  }

  const homeFavourite = homeWin > awayWin;
  const chance = Math.max(homeWin, awayWin);
  const [fav, rival] = homeFavourite ? [home, away] : [away, home];
  const [favPoints, rivalPoints] = homeFavourite ? [points.home, points.away] : [points.away, points.home];
  const [favMissing, rivalMissing] = homeFavourite ? [missing.home, missing.away] : [missing.away, missing.home];
  return {
    ...base,
    headline: chance >= 0.6 ? `${fav.name} es claro favorito` : chance >= 0.5 ? `${fav.name} es favorito` : `${fav.name} llega con una leve ventaja`,
    points: [
      { title: "Por qué", items: items(...favPoints.good, rivalMissing, ...rivalPoints.bad, homeFavourite ? homeEdge : null) },
      { title: "Qué puede complicarlo", items: items(favMissing, ...rivalPoints.good, ...favPoints.bad, homeFavourite ? null : homeEdge) },
    ].filter((p) => p.items.length > 0),
  };
}

/** Los dos últimos cruces cargados. */
function lastMeetings(played: PlayedMatch[], a: number, b: number): PlayedMatch[] {
  return played
    .filter((m) => (m.homeTeam.id === a && m.awayTeam.id === b) || (m.homeTeam.id === b && m.awayTeam.id === a))
    .slice(-2)
    .reverse();
}
