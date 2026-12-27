import http from "node:http";
import { AddressInfo } from "node:net";
import { describeAbsence, getAbsences, getScorers, parseCsv, returnDate, withXg } from "../services/premierExtras";
import { datasetFromMatches } from "../services/historicalDataProvider";
import { predictMatch } from "../services/predictionEngine";
import { buildPreview } from "../services/preview";
import { clearCache } from "../services/cache";
import { PlayedMatch } from "../types";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const DAY = 86_400_000;
const now = Date.now();
const iso = (days: number) => new Date(now + days * DAY).toISOString();
const NAMES = ["Manchester City", "Arsenal", "Tottenham Hotspur", "Leeds United", "Everton", "Chelsea", "Fulham", "Brentford"];
const SHORT = ["Man City", "Arsenal", "Spurs", "Leeds", "Everton", "Chelsea", "Fulham", "Brentford"];
const team = (id: number) => ({ id, name: NAMES[id - 1], shortName: NAMES[id - 1], leagueSlug: "premier-league" });

// Todos contra todos. Everton (5) crea muchas ocasiones y Chelsea (6) casi ninguna, con los mismos goles.
const played: PlayedMatch[] = [];
for (let h = 1; h <= 8; h++) for (let a = 1; a <= 8; a++) if (h !== a) played.push({ id: played.length + 1, date: iso(-57 + played.length), homeTeam: team(h), awayTeam: team(a), homeGoals: h === 1 ? 4 : 1, awayGoals: a === 1 ? 3 : 1 });
const season = (() => {
  const d = new Date(played[55].date);
  return d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0);
})();
const inSeason = played.filter((m) => {
  const d = new Date(m.date);
  return d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0) === season;
});
const xgOf = (id: number) => (id === 1 ? 3.5 : id === 5 ? 2.5 : id === 6 ? 0.3 : 1.2);

let down = false;
const source = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url ?? "");
  if (down) return res.writeHead(500).end();
  if (!url.startsWith(`/${season}-${season + 1}/`)) return res.writeHead(404).end();
  if (url.endsWith("/teams.csv")) return res.end("code,name\n" + SHORT.map((n, i) => `${100 + i},${n}`).join("\n"));
  if (url.endsWith("Premier League/GW1/matches.csv")) {
    return res.end(
      "gameweek,finished,home_team,away_team,home_expected_goals_xg,away_expected_goals_xg\n" +
        inSeason.map((m) => `1,True,${99 + m.homeTeam.id}.0,${99 + m.awayTeam.id}.0,${xgOf(m.homeTeam.id)},${xgOf(m.awayTeam.id)}`).join("\n")
    );
  }
  if (url.endsWith("By Gameweek/GW1/players.csv")) return res.end("player_id,team_code\n1,100\n2,100\n3,101\n4,101\n5,101\n6,101");
  if (url.endsWith("By Gameweek/GW1/playerstats.csv")) {
    return res.end(
      "id,status,chance_of_playing_next_round,web_name,news,goals_scored,starts,expected_goals,assists,penalties_order\n" +
        '1,i,0.0,Titular,"Knee injury - Unknown return date",1,10\n2,a,,Sano,,9,10,7.5,2,1.0\n' +
        "3,d,75.0,Duda,Hamstring injury - 75% chance of playing,0,9\n4,i,0.0,Suplente,Hip injury - Unknown return date,0,1\n" +
        "5,u,0.0,Vendido,Has joined Juventus,15,8,9,1,\n6,a,,Otro,,0,10"
    );
  }
  return res.writeHead(404).end();
});

async function main() {
  const rows = parseCsv('a,b\r\n1,"x, ""y"""\n2,\n');
  assert(rows.length === 2 && rows[0].b === 'x, "y"' && rows[1].b === "", "lee CSV con comas y comillas");

  const dec = Date.UTC(2026, 11, 27);
  assert(returnDate("Hip injury - Expected back 16 Jan", dec) === Date.UTC(2027, 0, 16), "una vuelta en enero es del año siguiente");
  assert(returnDate("Suspended until 30 Dec", dec) === Date.UTC(2026, 11, 30), "entiende el fin de una suspensión");
  assert(returnDate("Knee injury - Unknown return date", dec) === undefined, "sin fecha de vuelta no inventa una");
  assert(describeAbsence("i", "Achilles injury - Unknown return date") === "lesión en el tendón de Aquiles", "traduce la lesión");
  assert(describeAbsence("i", "Unspecified injury - 50%") === "lesión", "si no se sabe cuál es, dice solo lesión");

  await new Promise<void>((ok) => source.listen(0, "127.0.0.1", ok));
  process.env.PREMIER_EXTRAS_URL = `http://127.0.0.1:${(source.address() as AddressInfo).port}`;

  const enriched = await withXg("premier-league", played);
  assert(enriched.filter((m) => m.xg).length === inSeason.length, "asocia el xG aunque los nombres vengan abreviados");
  const strength = (matches: PlayedMatch[], id: number) => datasetFromMatches("premier-league", matches, now).statsByTeamId.get(id)!;
  assert(strength(enriched, 5).strength!.attack > strength(enriched, 6).strength!.attack * 1.5, "con los mismos goles, vale más quien crea más ocasiones");
  assert(strength(enriched, 5).goalsScoredHome === strength(played, 5).goalsScoredHome, "sin cambiar los goles que se muestran");

  const fixture = { id: 900, leagueSlug: "premier-league", date: iso(2), homeTeam: team(1), awayTeam: team(2) };
  const later = { ...fixture, id: 901, date: iso(20) };
  const computed = datasetFromMatches("premier-league", enriched, now);
  const dataset = { ...computed, teams: NAMES.map((_, i) => team(i + 1)), fixtures: [fixture, later], source: "football-data" as const, played: enriched };
  const prediction = predictMatch(fixture, computed.statsByTeamId.get(1)!, computed.statsByTeamId.get(2)!, computed.averages, "football-data");
  const preview = await buildPreview(dataset, fixture, prediction);
  assert(preview.headline.startsWith("Manchester City"), "la previa nombra al favorito");
  assert(preview.points[0].items.some((i) => i.includes("el mejor ataque")), "y explica por qué");
  assert(preview.points[1].items[0] === "Manchester City no contaría con Titular.", "y la baja que puede complicarlo");
  assert(preview.meetings.length === 2, "trae los últimos cruces");
  assert(preview.absences!.home.length === 1 && preview.absences!.away.length === 1, "solo cuenta titulares del plantel");
  assert(preview.absences!.away[0].chance === 75, "una duda se muestra con su probabilidad");

  assert(preview.scorers!.home!.name === "Sano" && preview.scorers!.home!.penalties, "la previa trae al goleador y dice si patea los penales");
  assert(preview.scorers!.away === undefined, "si nadie hizo goles no inventa un goleador");

  const scorers = (await getScorers("premier-league", dataset.teams, played[55].date))!;
  assert(scorers.gameweek === 1 && scorers.players[0].name === "Sano" && scorers.players[0].team.id === 1, "ordena los goleadores y los une a su equipo");
  assert(scorers.players[0].goals === 9 && scorers.players[0].xg === 7.5, "con sus goles y el valor de sus ocasiones");
  assert(!scorers.players.some((p) => p.name === "Vendido" || p.name === "Otro"), "sin los que se fueron de la liga ni los que no hicieron nada");
  assert((await getScorers("la-liga", dataset.teams, played[55].date)) === null, "sin fuente no hay goleadores");

  const far = await getAbsences(later, { home: false, away: false });
  assert(far!.home.length === 0 && far!.away.length === 0, "en un partido lejano no supone que siguen lesionados");
  assert((await getAbsences({ ...fixture, leagueSlug: "la-liga" }, { home: true, away: true })) === null, "sin fuente de bajas no dice que no hay");

  clearCache();
  down = true;
  assert((await withXg("premier-league", played)).every((m) => !m.xg), "si la fuente se cae, sigue solo con los goles");
  const plain = await buildPreview({ ...dataset, played }, fixture, prediction);
  assert(plain.absences === null && plain.scorers === null && plain.points.length > 0, "y la previa sale igual, sin bajas");
  source.close();
}

console.log("Pruebas de la previa...\n");
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
