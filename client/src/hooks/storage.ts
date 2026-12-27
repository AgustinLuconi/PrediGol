import { useSyncExternalStore } from "react";
import { MatchPrediction } from "../types";
import { Outcome } from "../utils/scoreMatrix";

/** Estado compartido entre pantallas que se guarda en el navegador cuando se puede. */
function createStore<T>(key: string, initial: T, valid: (value: unknown) => boolean) {
  let value = initial;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (valid(saved)) value = saved;
  } catch {
    // Almacenamiento bloqueado o dañado: se usa el valor inicial.
  }
  const listeners = new Set<() => void>();
  const set = (next: T) => {
    value = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Sin almacenamiento: dura lo que dure la visita.
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const get = () => value;
  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}

const followed = createStore<string[]>(
  "predigol-seguidas",
  ["premier-league", "la-liga", "serie-a", "bundesliga", "ligue-1"],
  Array.isArray
);

export const useFollowed = followed.use;
export function toggleFollowed(slug: string) {
  const list = followed.get();
  followed.set(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]);
}

export interface SavedPick {
  outcome: Outcome;
  league: string;
  /** Copia del partido, para poder mostrarlo cuando ya no está entre los próximos. */
  home?: string;
  away?: string;
  date?: string;
}
export type Picks = Record<string, SavedPick>;

const picks = createStore<Picks>(
  "predigol-prode",
  {},
  (v) => typeof v === "object" && v !== null && !Array.isArray(v)
);

export const usePicks = picks.use;

export function setPicks(entries: { match: MatchPrediction; outcome: Outcome | null }[]) {
  const next = { ...picks.get() };
  for (const { match, outcome } of entries) {
    if (outcome) {
      const { id, leagueSlug, homeTeam, awayTeam, date } = match.fixture;
      next[id] = { outcome, league: leagueSlug, home: homeTeam.name, away: awayTeam.name, date };
    }
    else delete next[match.fixture.id];
  }
  picks.set(next);
}

const identity = createStore<string>("predigol-jugador", "", (v) => typeof v === "string" && /^[\w-]{20,100}$/.test(v));

/** Enlace personal del Prode con amigos: es lo único que identifica a cada jugador. */
export const useToken = identity.use;
export const getToken = identity.get;
export const setToken = identity.set;
