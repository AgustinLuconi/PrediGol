import { predictMatch } from "../services/predictionEngine";
import { Fixture, LeagueAverages, TeamStats } from "../types";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const leagueAvg: LeagueAverages = { leagueSlug: "test", avgGoalsHome: 1.5, avgGoalsAway: 1.1 };

const strongTeam: TeamStats = {
  teamId: 1,
  teamName: "Equipo Fuerte",
  leagueSlug: "test",
  homeMatchesPlayed: 15,
  awayMatchesPlayed: 15,
  goalsScoredHome: 35,
  goalsConcededHome: 8,
  goalsScoredAway: 28,
  goalsConcededAway: 12,
  form: ["W", "W", "W", "D", "W"],
};

const weakTeam: TeamStats = {
  teamId: 2,
  teamName: "Equipo Débil",
  leagueSlug: "test",
  homeMatchesPlayed: 15,
  awayMatchesPlayed: 15,
  goalsScoredHome: 12,
  goalsConcededHome: 30,
  goalsScoredAway: 8,
  goalsConcededAway: 34,
  form: ["L", "L", "D", "L", "L"],
};

const fixture: Fixture = {
  id: 1,
  leagueSlug: "test",
  date: new Date().toISOString(),
  homeTeam: { id: 1, name: "Equipo Fuerte", shortName: "FUE", leagueSlug: "test" },
  awayTeam: { id: 2, name: "Equipo Débil", shortName: "DEB", leagueSlug: "test" },
};

const result = predictMatch(fixture, strongTeam, weakTeam, leagueAvg, "demo");

assert(result.probabilities.homeWin > result.probabilities.awayWin, "el equipo fuerte de local debe ser favorito");
assert(
  Math.abs(result.probabilities.homeWin + result.probabilities.draw + result.probabilities.awayWin - 1) < 0.01,
  "las probabilidades 1X2 deben sumar ~1"
);
assert(result.homeExpectedGoals > result.awayExpectedGoals, "goles esperados del local deben ser mayores");
assert(result.scoreProbabilities.length > 0, "debe haber marcadores probables");
assert(result.bothTeamsToScore.yes >= 0 && result.bothTeamsToScore.yes <= 1, "BTTS debe ser una probabilidad válida");

// Caso de dos equipos exactamente "promedio" (sus tasas coinciden con el promedio
// de la liga): el único factor diferenciador debe ser la ventaja de local.
const matches = 15;
const averageStats: TeamStats = {
  teamId: 3,
  teamName: "Equipo Promedio",
  leagueSlug: "test",
  homeMatchesPlayed: matches,
  awayMatchesPlayed: matches,
  goalsScoredHome: leagueAvg.avgGoalsHome * matches,
  goalsConcededHome: leagueAvg.avgGoalsAway * matches,
  goalsScoredAway: leagueAvg.avgGoalsAway * matches,
  goalsConcededAway: leagueAvg.avgGoalsHome * matches,
  form: ["W", "L", "D", "W", "L"], // forma neutra
};
const evenResult = predictMatch(
  { ...fixture, homeTeam: { ...fixture.homeTeam, name: "A" }, awayTeam: { ...fixture.awayTeam, name: "B" } },
  averageStats,
  averageStats,
  leagueAvg,
  "demo"
);
assert(evenResult.probabilities.homeWin > evenResult.probabilities.awayWin, "con dos equipos promedio debe existir ventaja de local");
assert(
  Math.abs(evenResult.homeExpectedGoals - leagueAvg.avgGoalsHome) < 0.05,
  "un equipo local promedio debe anotar cerca del promedio de goles de local"
);

console.log("\nResumen predicción equipo fuerte vs débil:", JSON.stringify(result.probabilities));
