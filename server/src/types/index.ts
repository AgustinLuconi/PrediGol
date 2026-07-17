export type LeagueTier = "liga" | "copa" | "seleccion";

/**
 * "historical" indica que las estadísticas de los equipos se calcularon a
 * partir del historial de varias temporadas guardado localmente (ver
 * server/src/scripts/ingestHistoricalData.ts), lo cual da predicciones más
 * precisas que la foto de la tabla de posiciones actual ("live") o los
 * datos de ejemplo ("demo").
 */
export type DataSource = "live" | "demo" | "historical";

export interface LeagueConfig {
  slug: string;
  name: string;
  country: string;
  apiFootballId: number;
  tier: LeagueTier;
  flag: string;
}

export interface Team {
  id: number;
  name: string;
  shortName: string;
  logo?: string;
  leagueSlug: string;
}

export type MatchResult = "W" | "D" | "L";

export interface TeamStats {
  teamId: number;
  teamName: string;
  leagueSlug: string;
  homeMatchesPlayed: number;
  awayMatchesPlayed: number;
  goalsScoredHome: number;
  goalsConcededHome: number;
  goalsScoredAway: number;
  goalsConcededAway: number;
  form: MatchResult[];
}

export interface LeagueAverages {
  leagueSlug: string;
  avgGoalsHome: number;
  avgGoalsAway: number;
}

export interface Fixture {
  id: number;
  leagueSlug: string;
  date: string;
  homeTeam: Team;
  awayTeam: Team;
  venue?: string;
  round?: string;
}

export interface ScoreProbability {
  home: number;
  away: number;
  probability: number;
}

export interface OverUnderLine {
  line: number;
  over: number;
  under: number;
}

export interface PredictionResult {
  fixtureId: number;
  homeTeam: string;
  awayTeam: string;
  homeExpectedGoals: number;
  awayExpectedGoals: number;
  probabilities: {
    homeWin: number;
    draw: number;
    awayWin: number;
  };
  scoreProbabilities: ScoreProbability[];
  mostLikelyScore: ScoreProbability;
  overUnder: OverUnderLine[];
  bothTeamsToScore: { yes: number; no: number };
  formFactor: { home: number; away: number };
  confidence: "baja" | "media" | "alta";
  dataSource: DataSource;
}
