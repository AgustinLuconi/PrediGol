import { Round, roundStart } from "./rounds";

export type MedalId = "fecha" | "exactos" | "racha" | "modelo" | "completa" | "unico" | "comodin";

/** Lo que hizo una persona en un partido terminado que pronosticó. */
export interface Played {
  matchId: number;
  kickoff: number;
  hit: boolean;
  exact: boolean;
  joker: boolean;
}

export interface Profile {
  id: number;
  /** Aciertos seguidos hasta hoy, entre los partidos que pronosticó. */
  streak: number;
  best: number;
  /** Cuántas veces ganó cada medalla. */
  medals: Record<MedalId, number>;
}

export const EXACT_IN_ROUND = 3;
export const STREAK = 5;
/** Con menos partidos, completar una fecha no tiene mérito. */
const MIN_MATCHES = 3;

/** `played` va ordenado del partido más viejo al más nuevo. */
export function buildProfiles(people: { id: number; played: Played[] }[], rounds: Round[]): Profile[] {
  const exactBy = new Map<number, number>();
  for (const { played } of people) {
    for (const p of played) if (p.exact) exactBy.set(p.matchId, (exactBy.get(p.matchId) ?? 0) + 1);
  }
  const closed = rounds.filter((r) => r.closed);

  return people.map(({ id, played }) => {
    let streak = 0;
    let best = 0;
    let streaks = 0;
    const exactByRound = new Map<number, number>();
    for (const p of played) {
      streak = p.hit ? streak + 1 : 0;
      best = Math.max(best, streak);
      if (streak === STREAK) streaks++;
      const round = roundStart(p.kickoff);
      if (p.exact) exactByRound.set(round, (exactByRound.get(round) ?? 0) + 1);
    }
    const mine = (r: Round) => r.rows.find((row) => row.id === id);
    return {
      id,
      streak,
      best,
      medals: {
        fecha: closed.filter((r) => r.winners.includes(id)).length,
        exactos: [...exactByRound.values()].filter((n) => n >= EXACT_IN_ROUND).length,
        racha: streaks,
        modelo: closed.filter((r) => (mine(r)?.points ?? 0) > (r.rows.find((row) => row.id === "modelo")?.points ?? Infinity)).length,
        completa: closed.filter((r) => r.finished >= MIN_MATCHES && mine(r)?.played === r.finished).length,
        unico: people.length < 3 ? 0 : played.filter((p) => p.exact && exactBy.get(p.matchId) === 1).length,
        comodin: played.filter((p) => p.joker && p.exact).length,
      },
    };
  });
}
