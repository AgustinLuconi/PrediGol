import { DataSource, MatchEvaluation, ModelAccuracy, Outcome, PlayedMatch, TeamStats } from "../types";
import { DomesticLeague, withDomesticForm } from "./domesticForm";
import { datasetFromMatches } from "./historicalDataProvider";
import { bestScorePick, predictMatch } from "./predictionEngine";

const outcomeOf = (home: number, away: number): Outcome => (home > away ? "local" : home === away ? "empate" : "visita");

const BINS = [
  { from: 0, to: 0.4, label: "Menos de 40%" },
  { from: 0.4, to: 0.5, label: "40% a 50%" },
  { from: 0.5, to: 0.6, label: "50% a 60%" },
  { from: 0.6, to: 1.01, label: "60% o más" },
];

const matchesOf = (s?: TeamStats) => (s ? s.form.length : 0);

/**
 * Repasa los partidos jugados prediciendo cada uno solo con lo que se sabía el
 * día anterior, y compara con lo que pasó. `minPrevious` (hasta 5) evita juzgar
 * predicciones de equipos sin antecedentes.
 */
export function evaluateModel(
  slug: string,
  played: PlayedMatch[],
  source: DataSource,
  minPrevious: number,
  domestic?: DomesticLeague[]
): MatchEvaluation[] {
  const evaluations: MatchEvaluation[] = [];
  let start = 0;
  while (start < played.length) {
    const day = played[start].date.slice(0, 10);
    let end = start;
    while (end < played.length && played[end].date.slice(0, 10) === day) end++;

    const now = Date.parse(day);
    const today = played.slice(start, end);
    let known = datasetFromMatches(slug, played.slice(0, start), now);
    if (domestic) known = withDomesticForm(known, today.flatMap((m) => [m.homeTeam, m.awayTeam]), domestic, now);
    for (const match of today) {
      const home = known.statsByTeamId.get(match.homeTeam.id);
      const away = known.statsByTeamId.get(match.awayTeam.id);
      if (!home || !away || Math.min(matchesOf(home), matchesOf(away)) < minPrevious) {
        evaluations.push({ match });
        continue;
      }
      const fixture = { id: match.id, leagueSlug: slug, date: match.date, homeTeam: match.homeTeam, awayTeam: match.awayTeam };
      const prediction = predictMatch(fixture, home, away, known.averages, source);
      const p = prediction.probabilities;
      const bestScore = bestScorePick(prediction.homeExpectedGoals, prediction.awayExpectedGoals);
      const best = Math.max(p.homeWin, p.draw, p.awayWin);
      const pick: Outcome = p.homeWin === best ? "local" : p.awayWin === best ? "visita" : "empate";
      evaluations.push({ match, probabilities: p, pick, best: bestScore, hit: pick === outcomeOf(match.homeGoals, match.awayGoals) });
    }
    start = end;
  }
  return evaluations;
}

export function summarize(evaluations: MatchEvaluation[]): ModelAccuracy | null {
  const judged = evaluations.flatMap((e) => (e.probabilities ? [{ ...e, best: Math.max(...Object.values(e.probabilities)) }] : []));
  if (judged.length === 0) return null;
  return {
    total: judged.length,
    hits: judged.filter((e) => e.hit).length,
    homeWins: judged.filter((e) => e.match.homeGoals > e.match.awayGoals).length,
    from: judged[0].match.date,
    to: judged[judged.length - 1].match.date,
    bins: BINS.map((bin) => {
      const inside = judged.filter((e) => e.best >= bin.from && e.best < bin.to);
      return {
        label: bin.label,
        total: inside.length,
        hits: inside.filter((e) => e.hit).length,
        expected: inside.length ? inside.reduce((s, e) => s + e.best, 0) / inside.length : 0,
      };
    }),
  };
}
