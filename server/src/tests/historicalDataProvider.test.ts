import os from "node:os";
import path from "node:path";
import fs from "node:fs";

// El path de la DB se lee al importar server/src/db/connection.ts, así que
// hay que fijar la variable de entorno ANTES de requerir cualquier módulo
// que dependa de ella (por eso se usa require() en vez de import estático,
// que se hoistea al inicio del archivo).
const TMP_DB_PATH = path.join(os.tmpdir(), `predigol-test-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
process.env.HISTORICAL_DB_PATH = TMP_DB_PATH;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { upsertMatches, recordIngestion, getIngestionStatus } = require("../db/historicalRepository");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { computeHistoricalDataset, hasSufficientHistoricalData } = require("../services/historicalDataProvider");

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const LEAGUE = "test-league";
const TEAM_X = 1001;
const TEAM_Y = 1002;

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

// --- Caso 1: pocos partidos => no hay suficiente historial ---
upsertMatches([
  {
    fixtureId: 1,
    leagueSlug: LEAGUE,
    season: 2023,
    date: daysAgoIso(10),
    homeTeamId: TEAM_X,
    homeTeamName: "Equipo X",
    awayTeamId: TEAM_Y,
    awayTeamName: "Equipo Y",
    homeGoals: 2,
    awayGoals: 1,
    status: "FT",
  },
]);
assert(!hasSufficientHistoricalData(LEAGUE), "con 1 partido no debe considerarse historial suficiente");

// --- Caso 2: decaimiento por antigüedad ---
// Se usa un par de equipos aparte (Z/W) para no mezclar con el partido de X/Y del caso 1.
// Partido viejo (casi 3 años): Equipo Z anota 0 de local.
// Partido reciente (10 días): Equipo Z anota 4 de local.
// El promedio ponderado debe estar mucho más cerca del partido reciente que
// del promedio simple (2.0), demostrando que el decaimiento funciona.
const TEAM_Z = 2001;
const TEAM_W = 2002;
upsertMatches([
  {
    fixtureId: 2,
    leagueSlug: LEAGUE,
    season: 2021,
    date: daysAgoIso(1000),
    homeTeamId: TEAM_Z,
    homeTeamName: "Equipo Z",
    awayTeamId: TEAM_W,
    awayTeamName: "Equipo W",
    homeGoals: 0,
    awayGoals: 0,
    status: "FT",
  },
  {
    fixtureId: 3,
    leagueSlug: LEAGUE,
    season: 2024,
    date: daysAgoIso(10),
    homeTeamId: TEAM_Z,
    homeTeamName: "Equipo Z",
    awayTeamId: TEAM_W,
    awayTeamName: "Equipo W",
    homeGoals: 4,
    awayGoals: 0,
    status: "FT",
  },
]);

const dataset = computeHistoricalDataset(LEAGUE);
const statsZ = dataset.statsByTeamId.get(TEAM_Z);
assert(Boolean(statsZ), "debe haber estadísticas calculadas para el Equipo Z");
if (statsZ) {
  const avgHomeGoals = statsZ.goalsScoredHome / statsZ.homeMatchesPlayed;
  assert(avgHomeGoals > 3.0, `el promedio ponderado (${avgHomeGoals.toFixed(2)}) debe priorizar el partido reciente sobre el viejo`);
}

// --- Caso 3: forma reciente ordenada correctamente (más reciente al final) ---
if (statsZ) {
  assert(statsZ.form[statsZ.form.length - 1] === "W", "el resultado más reciente del Equipo Z (4-0 de local) debe ser una victoria");
}

// --- Caso 4: umbral de confianza con suficientes partidos ---
const bulkMatches = Array.from({ length: 35 }, (_, i) => ({
  fixtureId: 100 + i,
  leagueSlug: LEAGUE,
  season: 2022,
  date: daysAgoIso(200 + i),
  homeTeamId: TEAM_X,
  homeTeamName: "Equipo X",
  awayTeamId: TEAM_Y,
  awayTeamName: "Equipo Y",
  homeGoals: 1,
  awayGoals: 1,
  status: "FT",
}));
upsertMatches(bulkMatches);
assert(hasSufficientHistoricalData(LEAGUE), "con más de 30 partidos debe considerarse historial suficiente");

// --- Caso 5: registro de ingestas ---
recordIngestion(LEAGUE, 2024, 2);
recordIngestion(LEAGUE, 2023, 1);
const status = getIngestionStatus(LEAGUE);
assert(status.seasons.length === 2, "debe haber metadata de ingesta para 2 temporadas");
assert(status.totalMatches === 3 + 35, "el total de partidos debe coincidir con lo insertado");

// limpieza
try {
  fs.rmSync(TMP_DB_PATH, { force: true });
  fs.rmSync(`${TMP_DB_PATH}-wal`, { force: true });
  fs.rmSync(`${TMP_DB_PATH}-shm`, { force: true });
} catch {
  // no crítico
}

console.log("\nPruebas de historicalDataProvider finalizadas.");
