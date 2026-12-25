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
  ["liga-profesional-argentina", "premier-league", "champions-league", "libertadores"],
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
    if (outcome) next[match.fixture.id] = { outcome, league: match.fixture.leagueSlug };
    else delete next[match.fixture.id];
  }
  picks.set(next);
}
