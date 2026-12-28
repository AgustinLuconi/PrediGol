import http from "node:http";
import { AddressInfo } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { Database, useDatabase } from "../groups/database";
import { clearCache } from "../services/cache";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const HOUR = 3_600_000;
const now = Date.now();
const YEAR = 2026;
const NAMES = ["Manchester City FC", "Arsenal FC", "Tottenham Hotspur FC", "Leeds United FC"];
interface Row { id: number; h: number; a: number; hours: number; status: string; goals?: [number, number] }
let rows: Row[] = [];

const api = http.createServer((req, res) => {
  const code = req.url?.match(/^\/competitions\/(\w+)\/matches$/)?.[1];
  if (!code) return res.writeHead(403).end("{}");
  res.setHeader("content-type", "application/json");
  res.end(
    JSON.stringify({
      matches: rows.map((r) => ({
        id: r.id, status: r.status, utcDate: new Date(now + r.hours * HOUR).toISOString(), season: { startDate: `${YEAR}-08-01` },
        homeTeam: { id: r.h, name: NAMES[r.h - 1] }, awayTeam: { id: r.a, name: NAMES[r.a - 1] },
        score: { duration: "REGULAR", fullTime: { home: r.goals?.[0] ?? null, away: r.goals?.[1] ?? null } },
      })),
    })
  );
});
const extras = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url ?? "");
  if (url === `/${YEAR}-${YEAR + 1}/teams.csv`) return res.end("code,name\n1,Man City\n2,Arsenal\n3,Spurs\n4,Leeds");
  if (url.endsWith("Premier League/GW1/matches.csv")) {
    return res.end("gameweek,finished,home_team,away_team,home_score,away_score,home_expected_goals_xg,away_expected_goals_xg\n1,True,3.0,4.0,2.0,1.0,1.5,0.9\n1,False,4.0,1.0,0.0,0.0,,");
  }
  return res.writeHead(404).end();
});
const listen = (s: http.Server) =>
  new Promise<string>((ok) => s.listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

async function main() {
  Object.assign(process.env, { FOOTBALL_DATA_KEY: "x", FOOTBALL_DATA_URL: await listen(api), PREMIER_EXTRAS_URL: await listen(extras) });
  const pg = new PGlite();
  const db = pg as unknown as Database;
  useDatabase(db);
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { fetchFootballData } = require("../services/footballDataClient") as typeof import("../services/footballDataClient");
  const load = async (slug: string, next: Row[]) => {
    rows = next;
    clearCache();
    const season = (await fetchFootballData(slug))!;
    return (id: number) => {
      const found = season.played.find((m) => m.id === id);
      return found ? `${found.homeGoals}-${found.awayGoals}` : season.fixtures.some((f) => f.id === id) ? "pendiente" : "nada";
    };
  };

  const first: Row[] = [
    { id: 1, h: 1, a: 2, hours: -30, status: "FINISHED", goals: [2, 0] },
    { id: 2, h: 2, a: 3, hours: -29, status: "FINISHED", goals: [1, 1] },
    { id: 3, h: 3, a: 1, hours: 40, status: "TIMED" },
  ];
  let of = await load("la-liga", first);
  assert(of(1) === "2-0" && of(3) === "pendiente", "lee resultados y pendientes");

  of = await load("la-liga", [{ ...first[0], status: "TIMED", goals: undefined }, first[1], first[2]]);
  assert(of(1) === "2-0", "si la fuente retrocede, el resultado no se pierde");
  of = await load("la-liga", [{ ...first[0], goals: [2, 1] }, first[1], first[2]]);
  assert(of(1) === "2-1", "si la fuente corrige un resultado, vale el nuevo");
  of = await load("la-liga", [{ ...first[0], status: "IN_PLAY", goals: [0, 0] }, first[1], first[2]]);
  assert(of(1) === "2-1", "y queda guardada la corrección");
  of = await load("la-liga", [{ ...first[0], status: "CANCELLED", goals: undefined }, { ...first[1], status: "TIMED", hours: 90, goals: undefined }, first[2]]);
  assert(of(1) === "nada", "si la fuente anula el partido, el resultado deja de valer");
  assert(of(2) === "pendiente", "si lo reprograma, vuelve a estar pendiente");

  const { rows: saved } = await db.query<{ key: string }>("SELECT key FROM known_results");
  assert(saved.length === 1 && saved[0].key === "PD:2026", "guarda por liga y temporada");

  const premier: Row[] = [
    { id: 11, h: 1, a: 2, hours: -50, status: "FINISHED", goals: [3, 0] },
    { id: 12, h: 3, a: 4, hours: -20, status: "TIMED" },
    { id: 13, h: 4, a: 1, hours: -20, status: "TIMED" },
    { id: 14, h: 2, a: 4, hours: 30, status: "TIMED" },
  ];
  of = await load("premier-league", premier);
  assert(of(12) === "2-1", "en la Premier completa con la otra fuente el resultado que falta");
  assert(of(13) === "nada" && of(14) === "pendiente", "sin inventar los que tampoco están ahí");
  of = await load("premier-league", [premier[0], { ...premier[1], hours: -1 }, premier[2], premier[3]]);
  assert(of(12) === "nada", "no toca un partido que puede estar jugándose");

  useDatabase({ query: () => Promise.reject(new Error("sin conexión")) });
  of = await load("la-liga", first);
  assert(of(1) === "2-0", "si la base no responde, sigue con lo que diga la fuente");

  api.close();
  extras.close();
  await pg.close();
}

console.log("Pruebas de resultados...\n");
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
