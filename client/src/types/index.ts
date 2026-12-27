export type LeagueTier = "liga" | "copa" | "seleccion";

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

export interface Fixture {
  id: number;
  leagueSlug: string;
  date: string;
  homeTeam: Team;
  awayTeam: Team;
  venue?: string;
  round?: string;
  timeTbd?: boolean;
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
  form: { home: MatchResult[]; away: MatchResult[] };
  confidence: "baja" | "media" | "alta";
  dataSource: DataSource;
}

export type DataSource = "live" | "demo" | "historical" | "football-data" | "openfootball";

export interface PlayedMatch {
  id: number;
  date: string;
  round?: string;
  homeTeam: Team;
  awayTeam: Team;
  homeGoals: number;
  awayGoals: number;
  extra?: string;
}

/** Un partido jugado y lo que el modelo decía antes de que empezara. */
export interface MatchEvaluation {
  match: PlayedMatch;
  probabilities?: PredictionResult["probabilities"];
  pick?: "local" | "empate" | "visita";
  hit?: boolean;
}

export interface ModelAccuracy {
  total: number;
  hits: number;
  homeWins: number;
  from: string;
  to: string;
  bins: { label: string; total: number; hits: number; expected: number }[];
}

export interface MatchPrediction {
  fixture: Fixture;
  prediction: PredictionResult;
}

export type TeamWithStats = Team & { stats: TeamStats | null };

export interface Standings {
  source: DataSource;
  resultsUntil?: string;
  zones: { label: string; short: string; from: number; to: number }[];
  note?: string;
  remaining: number;
  rows: {
    team: Team;
    position: number;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scored: number;
    conceded: number;
    points: number;
    adjustment: number;
    expectedPoints?: number;
    chances?: number[];
  }[];
}

export interface Absence {
  name: string;
  reason: string;
  chance?: number;
  goals: number;
  starts: number;
}

export interface MatchPreview {
  headline: string;
  summary: string;
  points: { title: string; items: string[] }[];
  meetings: PlayedMatch[];
  absences: { home: Absence[]; away: Absence[] } | null;
  scorers: { home?: Scorer; away?: Scorer } | null;
}

export interface Scorer {
  id: number;
  name: string;
  team: Team;
  goals: number;
  xg: number;
  assists: number;
  minutes: number;
  penalties: boolean;
}
