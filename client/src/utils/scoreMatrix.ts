/** Mismo corte que el motor del servidor (predictionEngine.ts). */
const MAX_GOALS = 8;

export type Outcome = "local" | "empate" | "visita";

export function outcomeOf(home: number, away: number): Outcome {
  return home > away ? "local" : home === away ? "empate" : "visita";
}

function poisson(lambda: number): number[] {
  const out = [Math.exp(-lambda)];
  for (let k = 1; k <= MAX_GOALS; k++) out.push((out[k - 1] * lambda) / k);
  return out;
}

/** Probabilidad de cada marcador: matrix[golesLocal][golesVisitante]. */
export function buildScoreMatrix(homeLambda: number, awayLambda: number): number[][] {
  const home = poisson(homeLambda);
  const away = poisson(awayLambda);
  const total = home.reduce((a, b) => a + b, 0) * away.reduce((a, b) => a + b, 0);
  return home.map((h) => away.map((a) => (h * a) / total));
}

/** Probabilidades 1X2 a partir de los goles esperados. */
export function outcomeProbabilities(matrix: number[][]) {
  const sum = { local: 0, empate: 0, visita: 0 };
  matrix.forEach((row, h) => row.forEach((p, a) => (sum[outcomeOf(h, a)] += p)));
  return { homeWin: sum.local, draw: sum.empate, awayWin: sum.visita };
}

export function mostLikelyScore(matrix: number[][]) {
  let best = { home: 0, away: 0, probability: 0 };
  matrix.forEach((row, home) =>
    row.forEach((probability, away) => {
      if (probability > best.probability) best = { home, away, probability };
    })
  );
  return best;
}

/** Marcador más probable entre los que dan ese resultado. */
export function likelyScoreFor(matrix: number[][], outcome: Outcome): { home: number; away: number } {
  let best = { home: 0, away: 0, p: -1 };
  matrix.forEach((row, home) =>
    row.forEach((p, away) => {
      if (outcomeOf(home, away) === outcome && p > best.p) best = { home, away, p };
    })
  );
  return { home: best.home, away: best.away };
}

/** Sortea un marcador respetando la probabilidad de cada uno. */
export function drawScore(matrix: number[][]): [number, number] {
  let r = Math.random();
  for (let h = 0; h < matrix.length; h++) {
    for (let a = 0; a < matrix[h].length; a++) {
      r -= matrix[h][a];
      if (r <= 0) return [h, a];
    }
  }
  return [0, 0];
}

export function favorite(p: { homeWin: number; draw: number; awayWin: number }): Outcome {
  const best = Math.max(p.homeWin, p.draw, p.awayWin);
  return p.homeWin === best ? "local" : p.awayWin === best ? "visita" : "empate";
}
