import {
  DataSource,
  Fixture,
  LeagueAverages,
  MatchResult,
  OverUnderLine,
  PredictionResult,
  ScoreProbability,
  TeamStats,
} from "../types";

const MAX_GOALS = 8; // corte de la matriz de resultados (probabilidad acumulada > 99.9%)
const MIN_LAMBDA = 0.15;
const MAX_LAMBDA = 5.5;

/** Factorial memoizado para la función de probabilidad de Poisson. */
const factorialCache: number[] = [1];
function factorial(n: number): number {
  if (factorialCache[n] !== undefined) return factorialCache[n];
  for (let i = factorialCache.length; i <= n; i++) {
    factorialCache[i] = factorialCache[i - 1] * i;
  }
  return factorialCache[n];
}

function poissonPmf(k: number, lambda: number): number {
  return (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Partidos "promedio" que se le suman a cada equipo antes de estimar su fuerza.
 * Sin esto, unos pocos resultados abultados daban predicciones demasiado seguras:
 * donde el modelo decía 72% se cumplía el 65%. El valor se eligió con la primera
 * mitad de 3.800 partidos reales y se comprobó con la segunda.
 */
const PRIOR_MATCHES = 6;

/** Con datos de la liga propia el punto de partida es mejor que un promedio, y pesa más. */
const DOMESTIC_PRIOR_MATCHES = 16;

/** Goles por partido, acercados a `expected` cuando hay poca muestra. */
function safeRate(goals: number, matches: number, expected: number, weight: number): number {
  return (goals + weight * expected) / (matches + weight);
}

/**
 * Convierte la forma reciente (W/D/L) en un multiplicador suave alrededor de 1.
 * Un equipo en gran racha ganadora recibe un pequeño empuje ofensivo/defensivo,
 * uno en mala racha recibe una pequeña penalización. El efecto es intencionalmente
 * acotado para no dominar sobre las estadísticas de temporada.
 */
function formMultiplier(form: MatchResult[]): number {
  if (form.length === 0) return 1;
  const weights = form.map((_, idx) => idx + 1); // partidos más recientes pesan más
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const score = form.reduce((sum, result, idx) => {
    const points = result === "W" ? 1 : result === "D" ? 0.5 : 0;
    return sum + points * weights[idx];
  }, 0);
  const normalized = score / totalWeight; // 0..1, 0.5 = forma neutra
  // Mapear 0..1 a un rango de 0.85..1.15
  return 0.85 + normalized * 0.3;
}

export interface TeamStrength {
  attackHome: number;
  defenseHome: number;
  attackAway: number;
  defenseAway: number;
  form: number;
}

export function computeTeamStrength(
  stats: TeamStats,
  leagueAvg: LeagueAverages
): TeamStrength {
  const { attack, defense } = stats.prior ?? { attack: 1, defense: 1 };
  const weight = stats.prior ? DOMESTIC_PRIOR_MATCHES : PRIOR_MATCHES;
  const { avgGoalsHome, avgGoalsAway } = leagueAvg;
  const homeScored = safeRate(stats.goalsScoredHome, stats.homeMatchesPlayed, avgGoalsHome * attack, weight);
  const homeConceded = safeRate(stats.goalsConcededHome, stats.homeMatchesPlayed, avgGoalsAway * defense, weight);
  const awayScored = safeRate(stats.goalsScoredAway, stats.awayMatchesPlayed, avgGoalsAway * attack, weight);
  const awayConceded = safeRate(stats.goalsConcededAway, stats.awayMatchesPlayed, avgGoalsHome * defense, weight);

  return {
    attackHome: homeScored / leagueAvg.avgGoalsHome,
    defenseHome: homeConceded / leagueAvg.avgGoalsAway,
    attackAway: awayScored / leagueAvg.avgGoalsAway,
    defenseAway: awayConceded / leagueAvg.avgGoalsHome,
    form: formMultiplier(stats.form),
  };
}

function buildScoreMatrix(homeLambda: number, awayLambda: number): number[][] {
  const matrix: number[][] = [];
  for (let h = 0; h <= MAX_GOALS; h++) {
    matrix.push([]);
    for (let a = 0; a <= MAX_GOALS; a++) {
      matrix[h][a] = poissonPmf(h, homeLambda) * poissonPmf(a, awayLambda);
    }
  }
  // Renormalizar para que sume 1 (compensa la cola truncada en MAX_GOALS)
  const total = matrix.flat().reduce((a, b) => a + b, 0);
  return matrix.map((row) => row.map((v) => v / total));
}

function confidenceFromSampleSize(homeStats: TeamStats, awayStats: TeamStats): "baja" | "media" | "alta" {
  const sample = (s: TeamStats) => s.homeMatchesPlayed + s.awayMatchesPlayed + (s.prior?.matches ?? 0);
  const totalMatches = sample(homeStats) + sample(awayStats);
  if (totalMatches < 10) return "baja";
  if (totalMatches < 30) return "media";
  return "alta";
}

/**
 * Marcador que más puntos espera en el Prode (3 por el exacto, 1 por el
 * resultado). No siempre es el más probable: con un local favorito, un 1-1
 * puede ser el marcador más repetido y aun así convenir el 1-0.
 */
export function bestScorePick(homeExpectedGoals: number, awayExpectedGoals: number): { home: number; away: number } {
  const matrix = buildScoreMatrix(homeExpectedGoals, awayExpectedGoals);
  const outcome = [0, 0, 0];
  matrix.forEach((row, h) => row.forEach((p, a) => (outcome[Math.sign(h - a) + 1] += p)));
  let best = { home: 0, away: 0, value: -1 };
  matrix.forEach((row, home) =>
    row.forEach((p, away) => {
      const value = 2 * p + outcome[Math.sign(home - away) + 1];
      if (value > best.value) best = { home, away, value };
    })
  );
  return { home: best.home, away: best.away };
}

export function predictMatch(
  fixture: Fixture,
  homeStats: TeamStats,
  awayStats: TeamStats,
  leagueAvg: LeagueAverages,
  dataSource: DataSource
): PredictionResult {
  const homeStrength = computeTeamStrength(homeStats, leagueAvg);
  const awayStrength = computeTeamStrength(awayStats, leagueAvg);

  const homeExpectedGoalsRaw =
    leagueAvg.avgGoalsHome * homeStrength.attackHome * awayStrength.defenseAway * homeStrength.form;
  const awayExpectedGoalsRaw =
    leagueAvg.avgGoalsAway * awayStrength.attackAway * homeStrength.defenseHome * awayStrength.form;

  const homeExpectedGoals = clamp(homeExpectedGoalsRaw, MIN_LAMBDA, MAX_LAMBDA);
  const awayExpectedGoals = clamp(awayExpectedGoalsRaw, MIN_LAMBDA, MAX_LAMBDA);

  const matrix = buildScoreMatrix(homeExpectedGoals, awayExpectedGoals);

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let btts = 0;
  const overUnderGoals: Record<number, number> = {};
  const scoreProbabilities: ScoreProbability[] = [];

  for (let h = 0; h <= MAX_GOALS; h++) {
    for (let a = 0; a <= MAX_GOALS; a++) {
      const p = matrix[h][a];
      if (h > a) homeWin += p;
      else if (h === a) draw += p;
      else awayWin += p;

      if (h > 0 && a > 0) btts += p;

      const totalGoals = h + a;
      for (const line of [1.5, 2.5, 3.5]) {
        if (totalGoals > line) {
          overUnderGoals[line] = (overUnderGoals[line] ?? 0) + p;
        }
      }

      scoreProbabilities.push({ home: h, away: a, probability: p });
    }
  }

  scoreProbabilities.sort((a, b) => b.probability - a.probability);
  const topScores = scoreProbabilities.slice(0, 6);
  const mostLikelyScore = topScores[0];

  const overUnder: OverUnderLine[] = [1.5, 2.5, 3.5].map((line) => ({
    line,
    over: overUnderGoals[line] ?? 0,
    under: 1 - (overUnderGoals[line] ?? 0),
  }));

  return {
    fixtureId: fixture.id,
    homeTeam: fixture.homeTeam.name,
    awayTeam: fixture.awayTeam.name,
    homeExpectedGoals: Number(homeExpectedGoals.toFixed(2)),
    awayExpectedGoals: Number(awayExpectedGoals.toFixed(2)),
    probabilities: {
      homeWin: Number(homeWin.toFixed(4)),
      draw: Number(draw.toFixed(4)),
      awayWin: Number(awayWin.toFixed(4)),
    },
    scoreProbabilities: topScores.map((s) => ({ ...s, probability: Number(s.probability.toFixed(4)) })),
    mostLikelyScore: { ...mostLikelyScore, probability: Number(mostLikelyScore.probability.toFixed(4)) },
    overUnder: overUnder.map((o) => ({ line: o.line, over: Number(o.over.toFixed(4)), under: Number(o.under.toFixed(4)) })),
    bothTeamsToScore: { yes: Number(btts.toFixed(4)), no: Number((1 - btts).toFixed(4)) },
    formFactor: { home: Number(homeStrength.form.toFixed(3)), away: Number(awayStrength.form.toFixed(3)) },
    confidence: confidenceFromSampleSize(homeStats, awayStats),
    dataSource,
  };
}
