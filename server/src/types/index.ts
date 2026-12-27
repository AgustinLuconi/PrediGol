export type LeagueTier = "liga" | "copa" | "seleccion";

/**
 * "historical" indica que las estadísticas de los equipos se calcularon a
 * partir del historial de varias temporadas guardado localmente (ver
 * server/src/scripts/ingestHistoricalData.ts), lo cual da predicciones más
 * precisas que la foto de la tabla de posiciones actual ("live") o los
 * datos de ejemplo ("demo").
 */
export type DataSource = "live" | "demo" | "historical" | "football-data" | "openfootball";

export type Outcome = "local" | "empate" | "visita";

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

/** Fuerza de partida de un equipo, relativa al promedio de la competición (1 = promedio). */
export interface TeamPrior {
  attack: number;
  /** Goles recibidos: más bajo es mejor. */
  defense: number;
  /** Partidos en los que se apoya. */
  matches: number;
}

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
  /** Calculada según los rivales que tuvo. Falta si solo hay una tabla de posiciones. */
  strength?: { attack: number; defense: number };
  /** Solo en copas: lo que el equipo hizo en su liga. */
  prior?: TeamPrior;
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
  /** Hay fecha pero todavía no hora confirmada. */
  timeTbd?: boolean;
}

export interface PlayedMatch {
  id: number;
  date: string;
  round?: string;
  homeTeam: Team;
  awayTeam: Team;
  /** Goles a los 90 minutos, que es lo que estima el modelo. */
  homeGoals: number;
  awayGoals: number;
  /** Goles que valían las ocasiones de cada uno. Solo donde hay una fuente (Premier League). */
  xg?: { home: number; away: number };
  /** Cómo terminó si hubo alargue o penales. */
  extra?: string;
}

/** Un partido jugado y lo que el modelo decía antes de que empezara. */
export interface MatchEvaluation {
  match: PlayedMatch;
  probabilities?: { homeWin: number; draw: number; awayWin: number };
  pick?: Outcome;
  /** Marcador con el que el modelo juega el Prode. */
  best?: { home: number; away: number };
  hit?: boolean;
}

export interface ModelAccuracy {
  total: number;
  hits: number;
  /** Aciertos que habría tenido elegir siempre al local. */
  homeWins: number;
  from: string;
  to: string;
  bins: { label: string; total: number; hits: number; expected: number }[];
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
  /** Últimos resultados de cada equipo, del más viejo al más reciente. */
  form: { home: MatchResult[]; away: MatchResult[] };
  confidence: "baja" | "media" | "alta";
  dataSource: DataSource;
}
