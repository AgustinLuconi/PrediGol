export const EXACT_POINTS = 3;
export const OUTCOME_POINTS = 1;

export interface Score {
  home: number;
  away: number;
}

/** 3 puntos por el marcador exacto; 1 por acertar solo quién gana o el empate. */
export function pointsFor(pick: Score, result: Score): number {
  if (pick.home === result.home && pick.away === result.away) return EXACT_POINTS;
  return Math.sign(pick.home - pick.away) === Math.sign(result.home - result.away) ? OUTCOME_POINTS : 0;
}

export interface StandingRow {
  id: number | "modelo";
  name: string;
  points: number;
  exact: number;
  /** Partidos terminados que pronosticó. */
  played: number;
  position: number;
}

/** Ordena por puntos y después por exactos; quienes empatan en ambos comparten puesto. */
export function rank(rows: Omit<StandingRow, "position">[]): StandingRow[] {
  const sorted = [...rows].sort((a, b) => b.points - a.points || b.exact - a.exact || a.name.localeCompare(b.name, "es"));
  let position = 0;
  return sorted.map((row, i) => {
    const previous = sorted[i - 1];
    if (!previous || previous.points !== row.points || previous.exact !== row.exact) position = i + 1;
    return { ...row, position };
  });
}
