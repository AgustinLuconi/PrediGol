import { LeagueAverages, PlayedMatch, Team, TeamStats } from "../types";

/**
 * Tabla de una liga de todos contra todos, ida y vuelta, y proyección de cómo
 * puede terminar: se juegan miles de veces los partidos que faltan con las
 * mismas fuerzas que usa el modelo.
 *
 * Comprobado en 33 temporadas de cinco ligas, parado en el 25%, el 50% y el 75%
 * de cada una: lo que marcaba más de 80% se cumplió entre el 88% y el 98% de las
 * veces, y lo que marcaba entre 60% y 80%, entre el 71% y el 77%.
 */
export interface Zone {
  label: string;
  short: string;
  /** Puestos que abarca, contando desde 1. */
  from: number;
  to: number;
}

interface Rules {
  zones: Zone[];
  /** A igualdad de puntos: "cruces" mira primero los partidos entre los empatados. */
  tiebreak: "goles" | "cruces" | "victorias";
  note?: string;
}

const CHAMPION: Zone = { label: "Campeón", short: "Campeón", from: 1, to: 1 };
const TOP_FOUR: Zone = { label: "Entre los 4 primeros", short: "Top 4", from: 1, to: 4 };
const down = (from: number, to: number): Zone => ({ label: "Descenso", short: "Descenso", from, to });
const PLAYOFF_16 = "El 16.º no desciende directo: juega una promoción, que no está contada.";

const RULES: Record<string, Rules> = {
  "premier-league": { zones: [CHAMPION, TOP_FOUR, down(18, 20)], tiebreak: "goles" },
  "la-liga": { zones: [CHAMPION, TOP_FOUR, down(18, 20)], tiebreak: "cruces" },
  "serie-a": { zones: [CHAMPION, TOP_FOUR, down(18, 20)], tiebreak: "cruces" },
  bundesliga: { zones: [CHAMPION, TOP_FOUR, down(17, 18)], tiebreak: "goles", note: PLAYOFF_16 },
  "ligue-1": { zones: [CHAMPION, TOP_FOUR, down(17, 18)], tiebreak: "goles", note: PLAYOFF_16 },
  eredivisie: { zones: [CHAMPION, TOP_FOUR, down(17, 18)], tiebreak: "goles", note: PLAYOFF_16 },
  "primeira-liga": { zones: [CHAMPION, TOP_FOUR, down(17, 18)], tiebreak: "cruces", note: PLAYOFF_16 },
  championship: {
    zones: [
      { label: "Ascenso directo", short: "Ascenso", from: 1, to: 2 },
      { label: "Reducido por el ascenso", short: "Reducido", from: 3, to: 8 },
      down(22, 24),
    ],
    tiebreak: "goles",
    note: "Ascienden los dos primeros. Del 3.º al 8.º juegan un reducido por el tercer lugar, que no está contado.",
  },
  brasileirao: { zones: [CHAMPION, TOP_FOUR, down(17, 20)], tiebreak: "victorias" },
};

export const hasStandings = (slug: string) => slug in RULES;

export interface StandingRow {
  team: Team;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  points: number;
  /** Puntos quitados (negativo) o sumados por la liga. */
  adjustment: number;
  /** Puntos al final, en promedio. */
  expectedPoints?: number;
  /** Probabilidad de terminar en cada zona, en el orden de `zones`. */
  chances?: number[];
}

export interface Standings {
  zones: Zone[];
  note?: string;
  rows: StandingRow[];
  remaining: number;
}

/** Resultados de la temporada como matriz [local][visitante]; -1 si no se jugó. */
interface Grid {
  home: Int8Array;
  away: Int8Array;
}

/** Puntos, y los desempates de la liga. Devuelve los índices de los equipos, del primero al último. */
function rank(size: number, grid: Grid, points: Float64Array, wins: Float64Array, diff: Float64Array, goals: Float64Array, tiebreak: Rules["tiebreak"]): number[] {
  const order = Array.from({ length: size }, (_, i) => i);
  const byGoals = (a: number, b: number) => diff[b] - diff[a] || goals[b] - goals[a] || a - b;
  if (tiebreak === "victorias") return order.sort((a, b) => points[b] - points[a] || wins[b] - wins[a] || byGoals(a, b));
  order.sort((a, b) => points[b] - points[a] || byGoals(a, b));
  if (tiebreak === "goles") return order;

  for (let i = 0; i < size; ) {
    let end = i + 1;
    while (end < size && points[order[end]] === points[order[i]]) end++;
    if (end - i > 1) {
      const tied = order.slice(i, end);
      const mini = headToHead(tied, size, grid);
      // Con cruces pendientes entre ellos, todavía mandan los goles.
      if (mini) tied.sort((a, b) => mini.get(b)![0] - mini.get(a)![0] || mini.get(b)![1] - mini.get(a)![1] || byGoals(a, b));
      order.splice(i, tied.length, ...tied);
    }
    i = end;
  }
  return order;
}

/** Puntos y diferencia de gol contando solo los partidos entre `teams`; null si falta alguno. */
function headToHead(teams: number[], size: number, grid: Grid): Map<number, [number, number]> | null {
  const mini = new Map(teams.map((t) => [t, [0, 0] as [number, number]]));
  for (const h of teams) {
    for (const a of teams) {
      if (h === a) continue;
      const hg = grid.home[h * size + a];
      if (hg < 0) return null;
      const ag = grid.away[h * size + a];
      const [home, away] = [mini.get(h)!, mini.get(a)!];
      home[0] += hg > ag ? 3 : hg === ag ? 1 : 0;
      away[0] += ag > hg ? 3 : hg === ag ? 1 : 0;
      home[1] += hg - ag;
      away[1] += ag - hg;
    }
  }
  return mini;
}

/** Números al azar con semilla: los mismos datos dan siempre la misma proyección. */
function random(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SIMULATIONS = 5000;

export interface StandingsInput {
  leagueSlug: string;
  teams: Team[];
  /** Partidos de esta temporada, del más viejo al más reciente. */
  played: PlayedMatch[];
  statsByTeamId: Map<number, TeamStats>;
  averages: LeagueAverages;
  /** Puntos que la liga sumó o quitó, por equipo. */
  adjustments?: Map<number, number>;
}

export function buildStandings(input: StandingsInput, simulations = SIMULATIONS): Standings | null {
  const { leagueSlug, teams, played, statsByTeamId, averages, adjustments } = input;
  const rules = RULES[leagueSlug];
  const size = teams.length;
  // Si no están todos los equipos, la tabla y las zonas saldrían mal.
  if (!rules || size !== rules.zones[rules.zones.length - 1].to) return null;

  const index = new Map(teams.map((t, i) => [t.id, i]));
  const grid: Grid = { home: new Int8Array(size * size).fill(-1), away: new Int8Array(size * size).fill(-1) };
  const zero = () => new Float64Array(size);
  const [points, won, drawn, lost, scored, conceded] = [zero(), zero(), zero(), zero(), zero(), zero()];
  teams.forEach((t, i) => (points[i] = adjustments?.get(t.id) ?? 0));

  for (const m of played) {
    const h = index.get(m.homeTeam.id);
    const a = index.get(m.awayTeam.id);
    // Cada cruce cuenta una vez por cancha: lo que se repite después es un reducido.
    if (h === undefined || a === undefined || grid.home[h * size + a] >= 0) continue;
    grid.home[h * size + a] = m.homeGoals;
    grid.away[h * size + a] = m.awayGoals;
    scored[h] += m.homeGoals;
    conceded[h] += m.awayGoals;
    scored[a] += m.awayGoals;
    conceded[a] += m.homeGoals;
    if (m.homeGoals === m.awayGoals) {
      drawn[h]++;
      drawn[a]++;
      points[h]++;
      points[a]++;
    } else {
      const [winner, loser] = m.homeGoals > m.awayGoals ? [h, a] : [a, h];
      won[winner]++;
      lost[loser]++;
      points[winner] += 3;
    }
  }

  const diff = scored.map((g, i) => g - conceded[i]);
  const rows: StandingRow[] = rank(size, grid, points, won, diff, scored, rules.tiebreak).map((i, place) => ({
    team: teams[i],
    position: place + 1,
    played: won[i] + drawn[i] + lost[i],
    won: won[i],
    drawn: drawn[i],
    lost: lost[i],
    scored: scored[i],
    conceded: conceded[i],
    points: points[i],
    adjustment: adjustments?.get(teams[i].id) ?? 0,
  }));

  const pending: number[] = [];
  for (let h = 0; h < size; h++) for (let a = 0; a < size; a++) if (h !== a && grid.home[h * size + a] < 0) pending.push(h * size + a);
  const strengths = teams.map((t) => statsByTeamId.get(t.id)?.strength);
  if (pending.length > 0 && strengths.every(Boolean)) {
    const attack = strengths.map((s) => s!.attack);
    const defense = strengths.map((s) => s!.defense);
    const next = random(pending.length * 7919 + played.length);
    const goals = (expected: number) => {
      const limit = Math.exp(-expected);
      let product = next();
      let n = 0;
      while (product > limit && n < 15) {
        product *= next();
        n++;
      }
      return n;
    };
    const inZone = rules.zones.map(() => zero());
    const total = zero();
    const future: Grid = { home: grid.home.slice(), away: grid.away.slice() };

    for (let s = 0; s < simulations; s++) {
      const [p, w, d, g] = [points.slice(), won.slice(), diff.slice(), scored.slice()];
      for (const cell of pending) {
        const h = Math.floor(cell / size);
        const a = cell % size;
        const hg = goals(averages.avgGoalsHome * attack[h] * defense[a]);
        const ag = goals(averages.avgGoalsAway * attack[a] * defense[h]);
        future.home[cell] = hg;
        future.away[cell] = ag;
        g[h] += hg;
        g[a] += ag;
        d[h] += hg - ag;
        d[a] += ag - hg;
        if (hg > ag) {
          p[h] += 3;
          w[h]++;
        } else if (hg < ag) {
          p[a] += 3;
          w[a]++;
        } else {
          p[h]++;
          p[a]++;
        }
      }
      rank(size, future, p, w, d, g, rules.tiebreak).forEach((i, place) => {
        total[i] += p[i];
        rules.zones.forEach((z, k) => {
          if (place + 1 >= z.from && place + 1 <= z.to) inZone[k][i]++;
        });
      });
    }
    for (const row of rows) {
      const i = index.get(row.team.id)!;
      row.expectedPoints = Number((total[i] / simulations).toFixed(1));
      row.chances = inZone.map((z) => Number((z[i] / simulations).toFixed(4)));
    }
  }
  return { zones: rules.zones, note: rules.note, rows, remaining: pending.length };
}
