import { domesticPriors, withDomesticForm } from "../services/domesticForm";
import { datasetFromMatches } from "../services/historicalDataProvider";
import { ApiMatch, parseMatches } from "../services/footballDataClient";
import { evaluateModel, summarize } from "../services/modelEvaluation";
import { kickoff, parseSeasons } from "../services/openFootballClient";
import { predictMatch } from "../services/predictionEngine";
import { displayName } from "../services/teamNames";
import { PlayedMatch, Team, TeamStats } from "../types";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

// --- Horarios ---
assert(kickoff("2026-12-26", "15:00", "Europe/Madrid").iso === "2026-12-26T14:00:00.000Z", "convierte hora de invierno de Madrid");
assert(kickoff("2026-08-22", "15:00", "Europe/London").iso === "2026-08-22T14:00:00.000Z", "convierte hora de verano de Londres");
assert(kickoff("2026-06-11", "13:00 UTC-6", "UTC").iso === "2026-06-11T19:00:00.000Z", "convierte el formato del Mundial");
assert(kickoff("2027-01-03", undefined, "Europe/Madrid").timeTbd, "sin hora, queda a confirmar");

// --- Nombres ---
assert(displayName("Arsenal FC") === "Arsenal", "limpia el sufijo FC");
assert(displayName("FC Internazionale Milano") === "Inter de Milán", "usa el nombre habitual en español");
assert(displayName("Sunderland AFC") === "Sunderland", "limpia el sufijo AFC");

// --- openfootball ---
const now = new Date("2026-12-25T12:00:00Z");
const open = parseSeasons(
  "la-liga",
  [
    [
      { date: "2026-08-20", team1: "A FC", team2: "B FC", score: { ft: [2, 1] } },
      { date: "2026-12-01", team1: "B FC", team2: "A FC" },
      { date: "2027-01-03", team1: "A FC", team2: "C FC" },
    ],
    [{ date: "2025-08-20", team1: "A FC", team2: "Descendido FC", score: { ft: [1, 1], et: [2, 1] } }],
  ],
  "Europe/Madrid",
  now
);
assert(open.played.length === 2 && open.played[0].date < open.played[1].date, "ordena los jugados del más viejo al más nuevo");
assert(open.fixtures.length === 1, "un partido pasado sin resultado no aparece como próximo");
assert(open.teams.length === 3, "los equipos de temporadas anteriores no se listan");
assert(open.played[0].extra === "2-1 en el alargue", "informa el alargue");
const moved = parseSeasons(
  "la-liga",
  [[{ date: "2026-08-20", team1: "A FC", team2: "B FC" }, { date: "2027-02-10", team1: "A FC", team2: "C FC" }]],
  "Europe/Madrid",
  now
);
assert(moved.fixtures[0].id === open.fixtures[0].id, "un partido reprogramado conserva su id");

// --- football-data.org ---
const team = (id: number) => ({ id, name: `Equipo ${id}`, crest: `https://ejemplo/${id}.png` });
const goals = (home: number | null, away: number | null) => ({ home, away });
const api = (m: Partial<ApiMatch>): ApiMatch => ({
  id: 1,
  utcDate: "2026-12-20T15:00:00Z",
  status: "FINISHED",
  homeTeam: team(1),
  awayTeam: team(2),
  score: { fullTime: goals(1, 0) },
  ...m,
});
const parsed = parseMatches(
  "champions-league",
  [
    api({}),
    api({ id: 2, score: { duration: "PENALTY_SHOOTOUT", fullTime: goals(5, 4), regularTime: goals(1, 1), penalties: goals(4, 3) } }),
    api({ id: 3, status: "SCHEDULED", utcDate: "2027-01-20T00:00:00Z", score: { fullTime: goals(null, null) } }),
    api({ id: 4, status: "TIMED", utcDate: "2027-01-21T20:00:00Z", score: { fullTime: goals(null, null) } }),
    api({ id: 5, status: "POSTPONED", utcDate: "2027-01-22T20:00:00Z", score: { fullTime: goals(null, null) } }),
    api({ id: 6, status: "TIMED", utcDate: "2027-02-22T20:00:00Z", homeTeam: { id: null, name: null }, score: { fullTime: goals(null, null) } }),
  ],
  [],
  now
);
assert(parsed.played.length === 2, "solo cuenta partidos terminados");
assert(parsed.played.some((m) => m.homeGoals === 1 && m.awayGoals === 1 && m.extra === "4-3 en penales"), "con penales usa los 90 minutos");
assert(parsed.fixtures.map((f) => f.id).join() === "3,4", "omite postergados y llaves sin equipos");
assert(parsed.fixtures[0].timeTbd === true && parsed.fixtures[1].timeTbd === false, "distingue hora confirmada");
assert(parsed.teams[0].logo === "https://ejemplo/1.png", "trae el escudo");

// --- Corrección por poca muestra ---
const stats = (id: number, matches: number, scored: number, conceded: number): TeamStats => ({
  teamId: id,
  teamName: "",
  leagueSlug: "t",
  homeMatchesPlayed: matches,
  awayMatchesPlayed: matches,
  goalsScoredHome: scored * matches,
  goalsConcededHome: conceded * matches,
  goalsScoredAway: scored * matches,
  goalsConcededAway: conceded * matches,
  form: [],
});
const t = (id: number): Team => ({ id, name: String(id), shortName: String(id), leagueSlug: "t" });
const fixture = { id: 1, leagueSlug: "t", date: "", homeTeam: t(1), awayTeam: t(2) };
const averages = { leagueSlug: "t", avgGoalsHome: 1.5, avgGoalsAway: 1.2 };
const win = (matches: number) =>
  predictMatch(fixture, stats(1, matches, 3, 0.5), stats(2, matches, 0.5, 3), averages, "openfootball").probabilities.homeWin;
assert(win(2) < win(20), "con pocos partidos la predicción es más prudente");

// --- Evaluación sin mirar el futuro ---
const played: PlayedMatch[] = Array.from({ length: 40 }, (_, i) => ({
  id: i,
  date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
  homeTeam: t(i % 2 ? 1 : 2),
  awayTeam: t(i % 2 ? 2 : 1),
  homeGoals: i % 2 ? 3 : 0,
  awayGoals: i % 2 ? 0 : 3,
}));
const evaluations = evaluateModel("t", played, "openfootball", 5);
assert(evaluations.length === 40 && !evaluations[4].probabilities, "no juzga partidos sin antecedentes");
assert(Boolean(evaluations[39].hit), "aprende que el equipo 1 siempre gana");
const changed = evaluateModel("t", played.map((m, i) => (i === 39 ? { ...m, homeGoals: 0, awayGoals: 9 } : m)), "openfootball", 5);
assert(
  JSON.stringify(changed[39].probabilities) === JSON.stringify(evaluations[39].probabilities),
  "el resultado de un partido no influye en su propia predicción"
);
const accuracy = summarize(evaluations)!;
assert(accuracy.bins.reduce((s, b) => s + b.total, 0) === accuracy.total, "los rangos suman el total");
assert(summarize([]) === null, "sin partidos no hay aciertos que informar");

// --- Champions con datos de la liga propia ---
const game = (id: number, day: number, home: number, away: number, hg: number, ag: number): PlayedMatch => ({
  id,
  date: new Date(Date.UTC(2026, 0, day)).toISOString(),
  homeTeam: t(home),
  awayTeam: t(away),
  homeGoals: hg,
  awayGoals: ag,
});
// El equipo 1 domina al 2 en Inglaterra; el 3 domina al 4, con los mismos resultados, en Países Bajos.
const domestic = [
  { key: "ENG" as const, played: Array.from({ length: 20 }, (_, i) => (i % 2 ? game(i, 1 + i, 1, 2, 3, 0) : game(i, 1 + i, 2, 1, 0, 3))) },
  { key: "NED" as const, played: Array.from({ length: 20 }, (_, i) => (i % 2 ? game(100 + i, 1 + i, 3, 4, 3, 0) : game(100 + i, 1 + i, 4, 3, 0, 3))) },
];
const later = Date.UTC(2026, 1, 1);
const cup = withDomesticForm(datasetFromMatches("cl", [], later), [t(1), t(2), t(3), t(9)], domestic, later);
const cupWin = (home: number, away: number) =>
  predictMatch(
    { ...fixture, homeTeam: t(home), awayTeam: t(away) },
    cup.statsByTeamId.get(home)!,
    cup.statsByTeamId.get(away)!,
    cup.averages,
    "football-data"
  );
assert(cupWin(1, 2).probabilities.homeWin > cupWin(2, 1).probabilities.homeWin, "favorece al mejor de la liga");
assert(cupWin(1, 3).probabilities.homeWin > cupWin(3, 1).probabilities.homeWin, "pesa el nivel de la liga");
assert(cupWin(1, 9).probabilities.homeWin > 0.6, "predice contra un equipo de una liga sin datos");
assert(cupWin(1, 3).confidence === "alta" && cupWin(9, 9).confidence === "baja", "la confianza cuenta los partidos de liga");
assert(domesticPriors(domestic, Date.UTC(2026, 0, 1)).size === 0, "no usa partidos de liga posteriores a la fecha");
const leak = [{ key: "ENG" as const, played: [...domestic[0].played, game(50, 60, 2, 1, 9, 0)] }];
const cupMatch = [game(200, 40, 1, 2, 1, 1), game(201, 45, 2, 1, 0, 0)];
assert(
  JSON.stringify(evaluateModel("cl", cupMatch, "football-data", 1, leak)) ===
    JSON.stringify(evaluateModel("cl", cupMatch, "football-data", 1, [domestic[0]])),
  "un partido de liga futuro no cambia la evaluación"
);

// --- Fuerza según los rivales ---
// 1 y 2 hacen los mismos goles, pero 1 se los hace a la buena defensa (3) y 2 a la mala (4).
const rivals = Array.from({ length: 20 }, (_, i) => [
  game(300 + i, 1 + i, 1, 3, 2, 1),
  game(400 + i, 1 + i, 2, 4, 2, 1),
  game(500 + i, 1 + i, 5, 3, 0, 1),
  game(600 + i, 1 + i, 5, 4, 4, 1),
]).flat();
const fitted = datasetFromMatches("t", rivals, later).statsByTeamId;
assert(fitted.get(1)!.strength!.attack > fitted.get(2)!.strength!.attack * 1.2, "vale más hacerle goles a una buena defensa");
const twoSeasons = [...Array.from({ length: 30 }, (_, i) => game(700 + i, 1 + i, 1, 2, 1, 1)), game(800, 220, 6, 1, 1, 1)];
const promoted = datasetFromMatches("t", twoSeasons, Date.UTC(2026, 7, 20)).statsByTeamId;
assert(promoted.get(6)!.strength!.attack < promoted.get(1)!.strength!.attack, "un recién ascendido parte por debajo del promedio");

console.log("\nPruebas de datos abiertos finalizadas.");
