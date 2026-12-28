import { StandingRow } from "./scoring";

const DAY_MS = 86_400_000;
export const WEEK_MS = 7 * DAY_MS;
/** El Prode corta los días con la hora argentina (UTC-3, sin cambio de horario). */
const OFFSET_MS = 3 * 60 * 60 * 1000;
/** El 1/1/1970 fue jueves: el primer martes fue el 6. */
const FIRST_TUESDAY_MS = 5 * DAY_MS;
/** Un partido que sigue sin resultado tanto después no se jugó: no frena el cierre de la fecha. */
const GIVE_UP_MS = 3 * DAY_MS;

/**
 * Una fecha va de martes a lunes: así entran juntos los partidos de copa de la
 * semana y el fin de semana completo, que en varias ligas termina el lunes.
 * Agrupa ligas distintas, que no comparten el número de jornada.
 */
export const roundStart = (kickoff: number) => {
  const local = kickoff - OFFSET_MS - FIRST_TUESDAY_MS;
  return Math.floor(local / WEEK_MS) * WEEK_MS + FIRST_TUESDAY_MS + OFFSET_MS;
};

export interface Round {
  /** Primer y último día, al mediodía para que se lean igual en cualquier huso. */
  from: string;
  to: string;
  matches: number;
  finished: number;
  closed: boolean;
  /** Quienes ganaron la fecha; vacío si sigue abierta. */
  winners: number[];
  rows: StandingRow[];
}

/** De la más nueva a la más vieja, solo las que ya tienen algún resultado. */
export function buildRounds<M extends { kickoff: Date | string; home_goals: number | null; away_goals: number | null }>(
  matches: M[],
  standings: (finished: M[]) => StandingRow[],
  now: number
): Round[] {
  const byStart = new Map<number, M[]>();
  for (const m of matches) {
    const start = roundStart(new Date(m.kickoff).getTime());
    byStart.set(start, [...(byStart.get(start) ?? []), m]);
  }
  return [...byStart]
    .sort(([a], [b]) => b - a)
    .flatMap(([start, all]) => {
      const finished = all.filter((m) => m.home_goals !== null && m.away_goals !== null);
      if (finished.length === 0) return [];
      const rows = standings(finished);
      const closed = finished.length === all.length || now > start + WEEK_MS + GIVE_UP_MS;
      const noon = (day: number) => new Date(start + (day + 0.5) * DAY_MS).toISOString();
      return [{ from: noon(0), to: noon(6), matches: all.length, finished: finished.length, closed, winners: closed ? winnersOf(rows) : [], rows }];
    });
}

/** El modelo compite, pero la fecha la gana una persona. Jugando solo no hay a quién ganarle. */
function winnersOf(rows: StandingRow[]): number[] {
  const people = rows.filter((r) => r.id !== "modelo");
  const best = people[0];
  if (people.length < 2 || best.points === 0) return [];
  return people.filter((r) => r.position === best.position).map((r) => r.id as number);
}
