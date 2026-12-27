import { PlayedMatch, TeamPrior } from "../types";
import { HistoricalDataset, datasetFromMatches } from "./historicalDataProvider";

/**
 * En una copa europea cada equipo juega muy pocos partidos. Para no predecir
 * casi a ciegas, se parte de lo que hizo en su liga, ajustado por el nivel de
 * esa liga.
 *
 * Los valores se ajustaron con las Champions 2021-22 a 2023-24 y se comprobaron
 * con las dos siguientes: en los 270 partidos que se podían evaluar de las dos
 * formas, los aciertos subieron de 52% a 56%.
 */
export type LeagueKey = "ENG" | "ESP" | "ITA" | "GER" | "FRA" | "POR" | "NED";

const LEVELS: Record<LeagueKey, number> = {
  ENG: 1.18,
  ESP: 1.08,
  ITA: 1.05,
  GER: 1.11,
  FRA: 1.08,
  POR: 0.93,
  NED: 0.79,
};

/** Equipos de ligas sin datos: en promedio rinden por debajo del resto. */
const UNKNOWN_LEAGUE: TeamPrior = { attack: 0.79, defense: 1 / 0.79, matches: 0 };

/** Dominar la liga propia no se traslada entero a Europa. */
const CARRY_OVER = 0.7;

/** Partidos "promedio" con los que se suaviza el rendimiento en la liga. */
const LEAGUE_PRIOR_MATCHES = 6;

export interface DomesticLeague {
  key: LeagueKey;
  /** Del más viejo al más reciente. */
  played: PlayedMatch[];
}

/** Punto de partida de cada equipo, usando solo partidos de liga anteriores a `now`. */
export function domesticPriors(leagues: DomesticLeague[], now: number): Map<number, TeamPrior> {
  const priors = new Map<number, TeamPrior>();
  for (const { key, played } of leagues) {
    const before = played.filter((m) => Date.parse(m.date) < now);
    if (before.length === 0) continue;
    const { statsByTeamId, averages } = datasetFromMatches(key, before, now);
    const average = (averages.avgGoalsHome + averages.avgGoalsAway) / 2;
    const relative = (goals: number, matches: number) =>
      (goals + LEAGUE_PRIOR_MATCHES * average) / (matches + LEAGUE_PRIOR_MATCHES) / average;

    for (const [id, s] of statsByTeamId) {
      const matches = s.homeMatchesPlayed + s.awayMatchesPlayed;
      priors.set(id, {
        attack: Math.pow(relative(s.goalsScoredHome + s.goalsScoredAway, matches), CARRY_OVER) * LEVELS[key],
        defense: Math.pow(relative(s.goalsConcededHome + s.goalsConcededAway, matches), CARRY_OVER) / LEVELS[key],
        matches,
      });
    }
  }
  return priors;
}

/**
 * Devuelve el dataset con el punto de partida de cada equipo de `teams`,
 * incluidos los que todavía no jugaron en la copa.
 */
export function withDomesticForm(
  dataset: HistoricalDataset,
  teams: { id: number; name: string }[],
  leagues: DomesticLeague[],
  now: number
): HistoricalDataset {
  const priors = domesticPriors(leagues, now);
  const statsByTeamId = new Map(dataset.statsByTeamId);
  for (const team of teams) {
    const stats = statsByTeamId.get(team.id) ?? {
      teamId: team.id,
      teamName: team.name,
      leagueSlug: dataset.averages.leagueSlug,
      homeMatchesPlayed: 0,
      awayMatchesPlayed: 0,
      goalsScoredHome: 0,
      goalsConcededHome: 0,
      goalsScoredAway: 0,
      goalsConcededAway: 0,
      form: [],
    };
    statsByTeamId.set(team.id, { ...stats, prior: priors.get(team.id) ?? UNKNOWN_LEAGUE });
  }
  return { ...dataset, statsByTeamId };
}
