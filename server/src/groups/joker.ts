import { roundStart, WEEK_MS } from "./rounds";

export const JOKER_FACTOR = 2;

/** Desde qué fecha y hasta cuál se pueden elegir comodines. Los ya jugados valen siempre. */
export interface JokerPeriod {
  joker_from: Date | string | null;
  joker_until: Date | string | null;
}

const ms = (value: Date | string | null) => (value === null ? null : new Date(value).getTime());

export function jokerAllowed(period: JokerPeriod, kickoff: number): boolean {
  const from = ms(period.joker_from);
  const until = ms(period.joker_until);
  const round = roundStart(kickoff);
  return from !== null && round >= from && (until === null || round < until);
}

/** Se prende y se apaga recién en la fecha siguiente: la que está en juego termina con las reglas con que empezó. */
export function switchJoker(period: JokerPeriod, on: boolean, now: number): { from: number | null; until: number | null } {
  const from = ms(period.joker_from);
  const until = ms(period.joker_until);
  const next = roundStart(now) + WEEK_MS;
  const running = from !== null && (until === null || until > now);
  if (on) return running ? { from, until: null } : { from: next, until: null };
  if (!running || from > now) return { from: null, until: null };
  return { from, until: until ?? next };
}
