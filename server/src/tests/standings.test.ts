import http from "node:http";
import { AddressInfo } from "node:net";
import { PlayedMatch, Team, TeamStats } from "../types";
import { buildStandings } from "../services/standings";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const team = (id: number): Team => ({ id, name: `Equipo ${id}`, shortName: `E${id}`, leagueSlug: "t" });
const teams = Array.from({ length: 20 }, (_, i) => team(i + 1));
let nextId = 1;
const match = (h: number, a: number, hg: number, ag: number): PlayedMatch => ({
  id: nextId++, date: "2026-09-01T15:00:00Z", homeTeam: team(h), awayTeam: team(a), homeGoals: hg, awayGoals: ag,
});
/** Cuanto más bajo el número, más fuerte. */
const stats = new Map(teams.map((t) => [t.id, { strength: { attack: 1.6 - t.id * 0.05, defense: 0.5 + t.id * 0.05 } } as TeamStats]));
const averages = { leagueSlug: "t", avgGoalsHome: 1.5, avgGoalsAway: 1.2 };
const build = (leagueSlug: string, played: PlayedMatch[], extra = {}) =>
  buildStandings({ leagueSlug, teams, played, statsByTeamId: stats, averages, ...extra }, 400)!;

async function main() {
  const start = build("premier-league", [match(5, 6, 2, 0), match(7, 8, 1, 1), match(5, 6, 0, 9)]);
  const five = start.rows[0];
  assert(five.team.id === 5 && five.points === 3 && five.played === 1, "suma los puntos y no cuenta dos veces el mismo cruce");
  assert(start.remaining === 378, "sabe cuántos partidos faltan");
  const sum = (zone: number) => start.rows.reduce((s, r) => s + r.chances![zone], 0);
  assert([1, 4, 3].every((n, zone) => Math.abs(sum(zone) - n) < 0.01), "las chances suman un campeón, cuatro primeros y tres descensos");
  const row = (id: number) => start.rows.find((r) => r.team.id === id)!;
  assert(row(1).chances![0] > row(10).chances![0] && row(20).chances![2] > row(1).chances![2], "los más fuertes pelean arriba y los más débiles abajo");
  assert(JSON.stringify(build("premier-league", [match(5, 6, 2, 0)]).rows) === JSON.stringify(build("premier-league", [match(5, 6, 2, 0)]).rows), "con los mismos datos da siempre lo mismo");

  // 1 y 2 empatan en puntos: 2 tiene mejor diferencia, pero 1 ganó los cruces.
  const tied = [match(1, 2, 1, 0), match(2, 1, 0, 0), match(2, 3, 9, 0), match(1, 3, 0, 1), match(2, 4, 0, 1)];
  assert(build("premier-league", tied).rows.findIndex((r) => r.team.id === 2) < build("premier-league", tied).rows.findIndex((r) => r.team.id === 1), "en Inglaterra desempata la diferencia de gol");
  assert(build("la-liga", tied).rows.findIndex((r) => r.team.id === 1) < build("la-liga", tied).rows.findIndex((r) => r.team.id === 2), "en España desempatan los partidos entre ellos");

  const punished = build("premier-league", [match(5, 6, 2, 0)], { adjustments: new Map([[5, -6]]) });
  const last = punished.rows[19];
  assert(last.team.id === 5 && last.points === -3 && last.adjustment === -6, "descuenta los puntos que quita la liga");

  const all: PlayedMatch[] = [];
  for (let h = 1; h <= 20; h++) for (let a = 1; a <= 20; a++) if (h !== a) all.push(match(h, a, h < a ? 1 : 0, h < a ? 0 : 1));
  const finished = build("premier-league", all);
  assert(finished.remaining === 0 && finished.rows[0].team.id === 1 && !finished.rows[0].chances, "terminada la temporada no proyecta nada");
  assert(buildStandings({ leagueSlug: "premier-league", teams: teams.slice(0, 12), played: [], statsByTeamId: stats, averages }) === null, "si faltan equipos no arma una tabla incompleta");
  assert(buildStandings({ leagueSlug: "mundial", teams, played: [], statsByTeamId: stats, averages }) === null, "las copas no tienen tabla");

  // Con football-data.org: repechajes afuera y sanciones desde la tabla oficial.
  const now = Date.now();
  let official = true;
  const provider = http.createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url?.startsWith("/competitions/BL1/standings")) {
      if (!official) return res.writeHead(500).end("{}");
      return res.end(JSON.stringify({ standings: [{ type: "TOTAL", table: [{ team: { id: 1 }, won: 2, draw: 0, points: 4 }] }] }));
    }
    if (!req.url?.startsWith("/competitions/BL1/matches") || req.url.includes("season=")) return res.writeHead(403).end("{}");
    const matches = [];
    for (let h = 1; h <= 18; h++) for (let a = 1; a <= 18; a++) if (h !== a) {
      const done = h <= 2;
      matches.push({
        id: h * 100 + a, utcDate: new Date(now + (done ? -30 : 30) * 86_400_000).toISOString(), status: done ? "FINISHED" : "TIMED", stage: "REGULAR_SEASON",
        season: { startDate: "2026-08-20" }, homeTeam: { id: h, name: `Club ${h}` }, awayTeam: { id: a, name: `Club ${a}` },
        score: { fullTime: done ? { home: a === 3 ? 1 : 0, away: 0 } : { home: null, away: null } },
      });
    }
    matches.push({ ...matches[0], id: 9999, stage: "RELEGATION", homeTeam: { id: 99, name: "Otra división" }, awayTeam: { id: 1, name: "Club 1" } });
    return res.end(JSON.stringify({ matches }));
  });
  await new Promise<void>((ok) => provider.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { FOOTBALL_DATA_KEY: "x", FOOTBALL_DATA_URL: `http://127.0.0.1:${(provider.address() as AddressInfo).port}` });
  delete process.env.API_FOOTBALL_KEY;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getLeagueDataset, getStandings } = require("../services/dataProvider");
  const table = await getStandings("bundesliga", await getLeagueDataset("bundesliga"));
  assert(table?.rows.length === 18, "un repechaje contra otra división no agrega equipos a la tabla");
  assert(table.rows.find((r: any) => r.team.id === 1).adjustment === -2, "toma las sanciones de la tabla oficial");
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require("../services/cache").clearCache();
  official = false;
  const plain = await getStandings("bundesliga", await getLeagueDataset("bundesliga"));
  assert(plain?.rows.every((r: any) => r.adjustment === 0), "si la tabla oficial falla, muestra la calculada");
  provider.close();
}

console.log("Pruebas de la tabla...\n");
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
