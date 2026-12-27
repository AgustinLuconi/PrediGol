import { TeamPrior } from "../types";

/**
 * Fuerza de cada equipo teniendo en cuenta a quién enfrentó: hacerle tres goles
 * a la mejor defensa vale más que hacérselos a la peor. Como la fuerza de cada
 * uno depende de la de sus rivales, se calcula repitiendo la cuenta hasta que
 * se estabiliza.
 *
 * Los valores de este archivo se eligieron con unos 11.000 partidos de cinco
 * ligas (2015-16 a 2022-23, sin 2020-21) y se comprobaron con otros 4.149 de
 * 2023-24 a 2026-27, que no se usaron para elegirlos: 53% de aciertos contra 51%
 * del cálculo anterior.
 */
export interface Strength {
  /** Goles que hace, relativos al promedio (1 = promedio). */
  attack: number;
  /** Goles que recibe: más bajo es mejor. */
  defense: number;
}

export interface WeightedMatch {
  homeId: number;
  awayId: number;
  homeGoals: number;
  awayGoals: number;
  /** Milisegundos. */
  date: number;
  /** Cuánto cuenta, según su antigüedad. */
  weight: number;
  /** Goles que valían las ocasiones de cada uno, si se conocen. */
  xg?: { home: number; away: number };
}

/**
 * Cuánto cuentan las ocasiones frente a los goles. Los goles tienen mucha
 * suerte: crear más ocasiones anticipa mejor lo que viene. Se eligió con 1.344
 * partidos de la Premier (2020-21 a 2023-24) y se comprobó con 726 posteriores.
 * En los 2.070 pasa de 51,8% a 52,8% de aciertos: poco, y no en todas las
 * temporadas. El error de las probabilidades (log loss) sí bajó en las siete.
 */
const XG_WEIGHT = 0.65;

/** Reemplaza los goles por una mezcla de goles y ocasiones donde hay datos. */
export function blendXg(matches: WeightedMatch[]): WeightedMatch[] {
  let goals = 0;
  let chances = 0;
  for (const m of matches) {
    if (!m.xg) continue;
    goals += m.weight * (m.homeGoals + m.awayGoals);
    chances += m.weight * (m.xg.home + m.xg.away);
  }
  if (chances === 0) return matches;
  // Las ocasiones suman algo más que los goles: se llevan a la misma escala.
  const scale = goals / chances;
  const mix = (scored: number, xg: number) => (1 - XG_WEIGHT) * scored + XG_WEIGHT * scale * xg;
  return matches.map((m) =>
    m.xg ? { ...m, homeGoals: mix(m.homeGoals, m.xg.home), awayGoals: mix(m.awayGoals, m.xg.away) } : m
  );
}

/** Goles esperados "promedio" que se le suman a cada equipo, para no exagerar con poca muestra. */
const PRIOR_GOALS = 6;

/** Un recién ascendido suele hacer menos goles y recibir más que el promedio. */
export const NEWCOMER: Strength = { attack: 0.85, defense: 1.15 };
const NEWCOMER_AFTER_MS = 150 * 24 * 60 * 60 * 1000;

const ITERATIONS = 12;

interface Entry extends Strength {
  start: Strength;
  scored: number;
  conceded: number;
  expected: number;
}

export interface StartingPoint {
  of: (teamId: number) => TeamPrior;
  /** Goles esperados que pesa ese punto de partida. */
  weight: number;
}

/** `matches` debe venir ordenado por fecha. Con `start`, cada equipo parte de ahí y no del promedio. */
export function fitStrengths(
  matches: WeightedMatch[],
  averages: { avgGoalsHome: number; avgGoalsAway: number },
  start?: StartingPoint
): Map<number, Strength> {
  const teams = new Map<number, Entry>();
  const prior = start?.weight ?? PRIOR_GOALS;
  const entry = (id: number, date: number) => {
    let team = teams.get(id);
    if (!team) {
      // Si aparece recién en la segunda temporada cargada, viene de una categoría menor.
      const isNew = date - matches[0].date > NEWCOMER_AFTER_MS;
      const from = start ? start.of(id) : isNew ? NEWCOMER : { attack: 1, defense: 1 };
      team = { attack: from.attack, defense: from.defense, start: from, scored: 0, conceded: 0, expected: 0 };
      teams.set(id, team);
    }
    return team;
  };
  const { avgGoalsHome, avgGoalsAway } = averages;
  const pairs = matches.map((m) => {
    const home = entry(m.homeId, m.date);
    const away = entry(m.awayId, m.date);
    home.scored += m.weight * m.homeGoals;
    home.conceded += m.weight * m.awayGoals;
    away.scored += m.weight * m.awayGoals;
    away.conceded += m.weight * m.homeGoals;
    return { home, away, weight: m.weight };
  });

  for (let i = 0; i < ITERATIONS; i++) {
    for (const t of teams.values()) t.expected = 0;
    for (const { home, away, weight } of pairs) {
      home.expected += weight * avgGoalsHome * away.defense;
      away.expected += weight * avgGoalsAway * home.defense;
    }
    for (const t of teams.values()) t.attack = (t.scored + prior * t.start.attack) / (t.expected + prior);

    for (const t of teams.values()) t.expected = 0;
    for (const { home, away, weight } of pairs) {
      home.expected += weight * avgGoalsAway * away.attack;
      away.expected += weight * avgGoalsHome * home.attack;
    }
    for (const t of teams.values()) t.defense = (t.conceded + prior * t.start.defense) / (t.expected + prior);
  }
  return new Map([...teams].map(([id, { attack, defense }]) => [id, { attack, defense }]));
}
