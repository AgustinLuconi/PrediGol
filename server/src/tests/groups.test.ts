import http from "node:http";
import { AddressInfo } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { Database, useDatabase } from "../groups/database";
import { clearCache } from "../services/cache";
import { jokerAllowed, switchJoker } from "../groups/joker";
import { Played, buildProfiles } from "../groups/medals";
import { buildRounds, roundStart } from "../groups/rounds";
import { pointsFor, rank } from "../groups/scoring";

const DAY = 86_400_000;
const team = (id: number) => ({ id, name: `Equipo ${id}` });
let pastRequests = 0;
const provider = http.createServer((req, res) => {
  if (!req.url?.startsWith("/competitions/PL/")) return res.writeHead(403).end("{}");
  if (req.url.includes("season=2025")) {
    pastRequests++;
    const past = { id: 9001, utcDate: "2026-03-01T15:00:00Z", status: "FINISHED", homeTeam: team(1), awayTeam: team(2), score: { fullTime: { home: 1, away: 0 } } };
    return res.end(JSON.stringify({ matches: [past] }));
  }
  const matches = Array.from({ length: 80 }, (_, i) => ({
    id: i + 1,
    utcDate: new Date(Date.now() + (i - 69.5) * DAY).toISOString(),
    status: i < 70 ? "FINISHED" : "TIMED",
    season: { startDate: "2026-08-01" },
    homeTeam: team((i % 4) + 1),
    awayTeam: team(((i + 1) % 4) + 1),
    score: { duration: "REGULAR", fullTime: i < 70 ? { home: i % 3, away: i % 2 } : { home: null, away: null } },
  }));
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ matches }));
});

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const listen = (server: http.Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`))
  );

// --- Puntaje ---
const s = (home: number, away: number) => ({ home, away });
assert(pointsFor(s(2, 1), s(2, 1)) === 3, "marcador exacto: 3 puntos");
assert(pointsFor(s(1, 0), s(3, 1)) === 1 && pointsFor(s(0, 0), s(2, 2)) === 1, "solo el resultado: 1 punto");
assert(pointsFor(s(1, 0), s(0, 1)) === 0 && pointsFor(s(1, 1), s(1, 0)) === 0, "resultado errado: 0 puntos");
const row = (name: string, points: number, exact: number) => ({ id: 1, name, points, exact, played: 1 });
assert(
  rank([row("A", 3, 0), row("B", 5, 1), row("C", 3, 1), row("D", 3, 0)]).map((r) => r.name + r.position).join() === "B1,C2,A3,D3",
  "ordena por puntos y exactos, y comparte el puesto en un empate"
);

// --- Fechas ---
const start = (iso: string) => new Date(roundStart(Date.parse(iso))).toISOString();
const TUESDAY = "2026-12-22T03:00:00.000Z";
assert(start("2026-12-22T03:00:00Z") === TUESDAY && start("2026-12-29T02:59:00Z") === TUESDAY, "una fecha va del martes al lunes a la noche, hora argentina");
assert(start("2026-12-22T02:59:00Z") === "2026-12-15T03:00:00.000Z", "el lunes a la noche es de la fecha anterior");
{
  const game = (kickoff: string, goals: number | null) => ({ kickoff, home_goals: goals, away_goals: goals });
  const people = (a: number, b: number) => () =>
    rank([{ id: 1, name: "Ana", points: a, exact: 0, played: 1 }, { id: 2, name: "Beto", points: b, exact: 0, played: 1 }, { id: "modelo", name: "El modelo", points: 9, exact: 0, played: 1 }]);
  const games = [game("2026-12-23T18:00:00Z", 1), game("2026-12-28T20:00:00Z", null)];
  const during = Date.parse("2026-12-28T21:00:00Z");
  const [open] = buildRounds(games, people(4, 2), during);
  assert(!open.closed && open.winners.length === 0 && open.finished === 1 && open.matches === 2, "con partidos por terminar la fecha no tiene ganador");
  assert(open.from.startsWith("2026-12-22") && open.to.startsWith("2026-12-28"), "informa el primer y el último día");
  const won = (a: number, b: number) => buildRounds([games[0]], people(a, b), during)[0].winners.join();
  assert(won(4, 2) === "1" && won(3, 3) === "1,2" && won(0, 0) === "", "gana quien más suma, se comparte en un empate y sin puntos no gana nadie");
  assert(buildRounds(games, people(4, 2), during + 5 * DAY)[0].winners.join() === "1", "un partido que nunca se jugó no frena el cierre");
  assert(buildRounds([games[1]], people(0, 0), during).length === 0, "sin resultados todavía no hay fecha");
}

// --- Rachas y medallas ---
{
  const game = (matchId: number, hit: boolean, exact = false, joker = false): Played => ({ matchId, kickoff: Date.parse("2026-12-23T18:00:00Z"), hit, exact, joker });
  const line = (id: number | "modelo", points: number, played = 6, position = 1) => ({ id, name: "", points, exact: 0, played, position });
  const round = { from: "", to: "", matches: 6, finished: 6, closed: true, winners: [1], rows: [line(1, 9), line("modelo", 5), line(2, 5, 4)] };
  const ana = [game(1, true, true, true), game(2, true, true), game(3, true, true), game(4, true), game(5, true), game(6, true)];
  const [a, b] = buildProfiles([{ id: 1, played: ana }, { id: 2, played: [game(1, true, true), game(2, true), game(4, false), game(5, true)] }, { id: 3, played: [] }], [round]);
  assert(a.streak === 6 && a.best === 6 && b.streak === 1 && b.best === 2, "cuenta la racha actual y la mejor");
  assert(JSON.stringify(a.medals) === JSON.stringify({ fecha: 1, exactos: 1, racha: 1, modelo: 1, completa: 1, unico: 2, comodin: 1 }), "entrega cada medalla según lo que hizo");
  assert(Object.values(b.medals).every((n) => n === 0), "empatarle al modelo o dejar partidos sin pronosticar no da medalla");
}

// --- Reglas del comodín ---
{
  const at = (iso: string) => Date.parse(iso);
  const now = at("2026-12-24T12:00:00Z");
  const next = at("2026-12-29T03:00:00Z");
  const period = ({ from, until }: { from: number | null; until: number | null }) => ({ joker_from: from ? new Date(from) : null, joker_until: until ? new Date(until) : null });
  const off = { joker_from: null, joker_until: null };
  const on = period(switchJoker(off, true, now));
  assert(!jokerAllowed(off, next) && !jokerAllowed(on, now) && jokerAllowed(on, next), "el comodín empieza en la fecha siguiente");
  assert(switchJoker(on, false, now).from === null, "se puede cancelar antes de que empiece");
  const ending = period(switchJoker(on, false, at("2026-12-30T12:00:00Z")));
  assert(jokerAllowed(ending, next) && !jokerAllowed(ending, at("2027-01-06T12:00:00Z")), "al apagarlo, la fecha en juego termina con comodín");
  assert(switchJoker(ending, true, at("2026-12-31T12:00:00Z")).until === null, "y se puede volver atrás");
}

async function main() {
  const providerUrl = await listen(provider);
  Object.assign(process.env, { NODE_ENV: "production", FOOTBALL_DATA_KEY: "clave", FOOTBALL_DATA_URL: providerUrl, OPENFOOTBALL_URL: `${providerUrl}/nada`,
    PREMIER_EXTRAS_URL: `${providerUrl}/nada` });
  delete process.env.API_FOOTBALL_KEY;
  delete process.env.DATABASE_URL;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createApp } = require("../app");
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { isPushService, sendReminders, useSender } = require("../groups/reminders") as typeof import("../groups/reminders");
  const server = http.createServer(createApp("/no-existe"));
  const base = await listen(server);

  const call = async (method: string, path: string, token?: string, body?: unknown, ip = "1.1.1.1") => {
    const res = await fetch(`${base}/api/prode${path}`, {
      method,
      headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };

  assert((await call("GET", "/me")).status === 503, "sin base de datos avisa que no está activado");
  const db = new PGlite();
  useDatabase(db as unknown as Database);

  // --- Crear y entrar ---
  assert((await call("POST", "/groups", undefined, { name: "x", leagues: ["premier-league"], playerName: "Ana" })).status === 400, "rechaza un nombre de grupo corto");
  assert((await call("POST", "/groups", undefined, { name: "Los pibes", leagues: ["inventada"], playerName: "Ana" })).status === 400, "rechaza competiciones que no existen");
  const created = await call("POST", "/groups", undefined, { name: "  Los   pibes ", leagues: ["premier-league"], playerName: "Ana" });
  const ana = created.body.token as string;
  const code = created.body.code as string;
  assert(created.status === 200 && ana.length >= 32 && /^[a-z2-9]{10}$/.test(code), "crea un grupo y entrega el enlace personal");
  const stored = await db.query<{ token_hash: string }>("SELECT token_hash FROM players");
  assert(!JSON.stringify(stored.rows).includes(ana), "la base no guarda el enlace, solo su hash");
  const preview = await call("GET", `/groups/${code}/preview`);
  assert(preview.body.name === "Los pibes" && preview.body.members === 1 && !JSON.stringify(preview.body).includes("Ana"), "la invitación no muestra quiénes juegan");
  assert((await call("POST", `/groups/${code}/join`, undefined, { playerName: "ANA" })).status === 409, "no permite dos nombres iguales");
  assert((await call("POST", `/groups/${code}/join`, undefined, { playerName: "Ana\u200b" })).status === 409, "ni disimulados con caracteres invisibles");
  assert((await call("POST", `/groups/${code}/join`, undefined, { playerName: "el modelo" })).status === 409, "ni hacerse pasar por el modelo");
  const beto = (await call("POST", `/groups/${code}/join`, undefined, { playerName: "Beto" })).body.token as string;
  const outsider = (await call("POST", "/groups", undefined, { name: "Otro grupo", leagues: ["la-liga"], playerName: "Zoe" })).body.token as string;

  // --- Permisos ---
  assert((await call("GET", `/groups/${code}`)).status === 401, "sin enlace personal no se ve el grupo");
  assert((await call("GET", `/groups/${code}`, "falso")).status === 401, "un enlace inventado no entra");
  assert((await call("GET", `/groups/${code}`, outsider)).status === 403, "quien no es del grupo no lo ve");

  // --- Pronosticar ---
  const view = (await call("GET", `/groups/${code}`, ana)).body;
  const [first, second] = view.upcoming;
  assert(view.upcoming.length === 10 && first.model !== null, "lista los próximos partidos con el pronóstico del modelo");
  assert(view.standings.some((r: any) => r.id === "modelo"), "el modelo participa de la tabla");
  const save = (token: string, matchId: number, home: number | null, away: number | null = null) => call("PUT", "/picks", token, { picks: [{ matchId, home, away }] });
  assert((await save(ana, first.id, 2, 1)).body.saved.length === 1, "guarda un pronóstico");
  assert((await save(ana, first.id, 3, 1)).status === 200, "y permite cambiarlo antes del partido");
  assert((await save(ana, first.id, -1, 1)).status === 400 && (await save(ana, first.id, 1.5, 1)).status === 400, "rechaza goles inválidos");
  assert((await save(outsider, first.id, 1, 1)).status === 409, "no se pronostica en una competición ajena a tus grupos");
  await save(beto, first.id, 1, 0);
  await save(beto, second.id, 0, 0);
  const hidden = (await call("GET", `/groups/${code}`, ana)).body;
  assert(hidden.upcoming[0].picked === 2 && hidden.upcoming[0].pick.home === 3, "muestra cuántos pronosticaron y tu pronóstico");
  assert(hidden.upcoming[1].pick === null && hidden.started.length === 0 && hidden.upcoming[1].picked === 1 && !("picks" in hidden.upcoming[1]), "no revela pronósticos ajenos antes del partido");
  assert((await save(beto, second.id, null)).body.saved.length === 1, "permite borrar un pronóstico");

  // --- Pendientes ---
  const mine = (await call("GET", "/me", ana)).body;
  assert(mine.pending.count === 1 && mine.pending.next.date === second.date && mine.groups[0].pending === 1, "avisa el pronóstico que falta en los próximos dos días");
  const extra = (await call("POST", "/groups", ana, { name: "Otro grupo", leagues: ["premier-league"] })).body;
  const both = (await call("GET", "/me", ana)).body;
  assert(both.groups.length === 2 && both.pending.count === 1, "un partido en dos grupos cuenta una sola vez");
  await call("DELETE", `/groups/${extra.code}`, ana);
  await save(ana, second.id, 1, 1);
  assert((await call("GET", "/me", ana)).body.pending === null, "con todo pronosticado no avisa nada");
  await save(ana, second.id, null);

  // --- Empieza y termina el partido ---
  await db.query("UPDATE groups SET created_at = now() - interval '30 days'");
  await db.query("UPDATE matches SET kickoff = now() - interval '1 minute' WHERE id = $1", [first.id]);
  assert((await save(ana, first.id, 0, 0)).status === 409, "empezado el partido, el pronóstico queda cerrado");
  assert((await save(ana, first.id, null)).status === 200 && (await db.query("SELECT 1 FROM picks WHERE match_id = $1", [first.id])).rows.length === 2, "y tampoco se puede borrar");
  const live = (await call("GET", `/groups/${code}`, ana)).body.started[0];
  assert(live.id === first.id && live.result === null && live.picks.find((p: any) => p.name === "Beto").pick.home === 1, "al empezar se ven los pronósticos de todos");
  await db.query("UPDATE matches SET home_goals = 3, away_goals = 1 WHERE id = $1", [first.id]);
  const detail = (await call("GET", `/groups/${code}`, beto)).body;
  const table = { general: detail.standings };
  const of = (list: any[], name: string) => list.find((r) => r.name === name);
  assert(of(table.general, "Ana").points === 3 && of(table.general, "Ana").exact === 1, "suma 3 puntos por el exacto");
  assert(of(table.general, "Beto").points === 1, "suma 1 punto por el resultado");
  assert(detail.rounds.length > 1 && detail.rounds[0].from > detail.rounds[1].from, "separa los partidos por fecha, de la más nueva a la más vieja");
  const sum = (name: string) => detail.rounds.reduce((n: number, r: any) => n + of(r.rows, name).points, 0);
  assert(["Ana", "Beto", "El modelo"].every((n) => sum(n) === of(table.general, n).points), "las fechas suman lo mismo que la tabla general");

  // --- Salir ---
  const ids = (await call("GET", `/groups/${code}`, ana)).body;
  const betoId = of(ids.standings, "Beto").id;
  assert((await call("DELETE", `/groups/${code}/members/${ids.me.id}`, beto)).status === 403, "un participante no puede sacar a otro");
  assert((await call("DELETE", `/groups/${code}/members/${ids.me.id}`, ana)).status === 200, "quien creó el grupo puede irse");
  assert((await call("GET", `/groups/${code}`, beto)).body.group.ownerId === betoId, "y el grupo pasa a quien sigue");
  assert((await call("DELETE", "/me", beto)).status === 200 && (await call("GET", "/me", beto)).status === 401, "se puede borrar todo lo propio");
  assert((await call("GET", `/groups/${code}/preview`)).status === 404, "un grupo sin nadie se borra");

  // --- Eliminar ---
  const caro = (await call("POST", "/groups", undefined, { name: "Para borrar", leagues: ["premier-league"], playerName: "Caro" }, "7.7.7.7")).body;
  const dani = (await call("POST", `/groups/${caro.code}/join`, undefined, { playerName: "Dani" }, "7.7.7.7")).body;
  await save(dani.token, second.id, 2, 2);
  const picksBefore = (await db.query("SELECT 1 FROM picks")).rows.length;
  assert((await call("DELETE", `/groups/${caro.code}`)).status === 401, "sin identificarse no se puede eliminar un grupo");
  assert((await call("DELETE", `/groups/${caro.code}`, dani.token)).status === 403, "un participante no puede eliminar el grupo");
  assert((await call("GET", `/groups/${caro.code}`, dani.token)).status === 200, "y el grupo sigue");
  const eva = (await call("POST", `/groups/${caro.code}/join`, undefined, { playerName: "Eva" }, "7.7.7.7")).body;
  const evaId = (await call("GET", "/me", eva.token)).body.player.id;
  assert((await call("DELETE", `/groups/${caro.code}/members/${evaId}`, eva.token)).status === 200 && (await call("GET", "/me", eva.token)).body.groups.length === 0, "un participante puede salir por su cuenta");
  assert((await call("GET", `/groups/${caro.code}/preview`)).body.members === 2, "sin afectar a los demás del grupo");
  assert((await call("DELETE", `/groups/${caro.code}`, caro.token)).status === 200, "quien lo creó puede eliminarlo aunque haya otros");
  assert((await call("GET", `/groups/${caro.code}`, dani.token)).status === 404 && (await call("GET", "/me", dani.token)).body.groups.length === 0, "y desaparece para todos");
  assert(picksBefore > 0 && (await db.query("SELECT 1 FROM picks")).rows.length === picksBefore, "pero cada uno conserva sus pronósticos");

  // --- Comodín ---
  const gala = (await call("POST", "/groups", undefined, { name: "Con comodín", leagues: ["premier-league"], playerName: "Gala" }, "5.5.5.5")).body;
  const hugo = (await call("POST", `/groups/${gala.code}/join`, undefined, { playerName: "Hugo" }, "5.5.5.5")).body;
  const joker = (token: string, matchId: number, on = true) => call("PUT", `/groups/${gala.code}/joker`, token, { matchId, on });
  const group = async (token: string) => (await call("GET", `/groups/${gala.code}`, token)).body;
  const roundOf = (m: any) => roundStart(Date.parse(m.date));
  const later = (await group(gala.token)).upcoming.filter((m: any, _i: number, all: any[]) => roundOf(m) > roundStart(Date.now()) && all.filter((x) => roundOf(x) === roundOf(m)).length > 2);
  const [j1, j2, j3] = later;
  assert(j1.joker === null && (await joker(gala.token, j1.id)).status === 409, "apagado, no se puede elegir comodín");
  assert((await call("PUT", `/groups/${gala.code}/settings`, hugo.token, { joker: true })).status === 403, "solo lo activa quien administra el grupo");
  await call("PUT", `/groups/${gala.code}/settings`, gala.token, { joker: true });
  assert((await joker(gala.token, j1.id)).status === 200 && (await joker(outsider, j1.id)).status === 404, "activado, lo eligen quienes están en el grupo");
  await joker(gala.token, j2.id);
  const stateOf = (detail: any, id: number) => detail.upcoming.find((m: any) => m.id === id)?.joker;
  const chosen = await group(gala.token);
  assert(stateOf(chosen, j1.id) === "libre" && stateOf(chosen, j2.id) === "elegido", "hay uno por fecha: elegir otro partido lo mueve");
  assert(stateOf(await group(hugo.token), j2.id) === "libre" && !JSON.stringify(await group(hugo.token)).includes("elegido"), "no revela el comodín ajeno antes del partido");
  for (const t of [gala.token, hugo.token]) await save(t, j2.id, 2, 0);
  // Pasa una semana: se corre todo hacia atrás, sin mover la fecha de cada partido respecto del comodín.
  const originalRound = new Date(roundOf(j2)).toISOString();
  await db.query("UPDATE groups SET created_at = now() - interval '30 days', joker_from = joker_from - interval '28 days'");
  await db.query("UPDATE matches SET kickoff = now() - interval '1 minute', home_goals = 2, away_goals = 0 WHERE id = $1", [j2.id]);
  await db.query("UPDATE jokers SET round = $1 WHERE round = $2", [new Date(roundStart(Date.now() - 60_000)).toISOString(), originalRound]);
  const scored = await group(hugo.token);
  assert(of(scored.standings, "Gala").points === 6 && of(scored.standings, "Hugo").points === 3 && of(scored.standings, "Gala").exact === 1, "el partido del comodín vale doble, solo para quien lo eligió");
  assert(scored.started.find((m: any) => m.id === j2.id).picks.filter((p: any) => p.joker).map((p: any) => p.name).join() === "Gala", "empezado el partido se ve quién lo usó");
  assert(scored.profiles.find((p: any) => p.id === of(scored.standings, "Gala").id).medals.comodin === 1 && of(scored.standings, "Gala").move !== undefined, "y da su medalla");
  await joker(gala.token, j2.id, false);
  assert(of((await group(gala.token)).standings, "Gala").points === 6, "ya jugado no se puede sacar");
  await db.query("UPDATE matches SET kickoff = now() + interval '1 second' WHERE id = $1", [j3.id]);
  if (roundStart(Date.now()) === roundStart(Date.now() + 1000)) assert((await joker(gala.token, j3.id)).status === 409, "ni usar otro en la misma fecha");
  await db.query("UPDATE matches SET kickoff = now() + interval '20 days' WHERE id = $1", [j2.id]);
  assert(of((await group(gala.token)).standings, "Gala").points === 3, "si el partido pasa a otra fecha, el comodín no corre");
  await call("DELETE", "/me", gala.token);
  await call("DELETE", "/me", hugo.token);

  // --- Avisos ---
  assert(isPushService("https://fcm.googleapis.com/fcm/send/x") && isPushService("https://web.push.apple.com/x") && isPushService("https://updates.push.services.mozilla.com/x"), "acepta los servicios de avisos conocidos");
  assert(!["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.malo.com/x", "https://malofcm.googleapis.com/x", "https://127.0.0.1/x", "https://fcm.googleapis.com:8080/x", "https://a@fcm.googleapis.com/x", "nada"].some(isPushService), "y ninguna otra dirección");
  const sent: { to: string; message: any; ttl: number }[] = [];
  let failWith = 0;
  useSender(async (to, message, ttl) => {
    if (failWith) throw Object.assign(new Error("falló"), { statusCode: failWith });
    sent.push({ to: to.endpoint, message, ttl });
  });
  const key = (await call("GET", "/push/key")).body.key;
  assert(key.length === 87 && (await call("GET", "/push/key")).body.key === key, "crea su clave una sola vez");
  const fran = (await call("POST", "/groups", undefined, { name: "Con avisos", leagues: ["premier-league"], playerName: "Fran" }, "6.6.6.6")).body;
  const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: Buffer.alloc(65, 4).toString("base64url"), auth: Buffer.alloc(16, 1).toString("base64url") } });
  assert((await call("PUT", "/push", undefined, { subscription: device(1) })).status === 401, "para recibir avisos hay que estar jugando");
  assert((await call("PUT", "/push", fran.token, { subscription: { ...device(1), endpoint: "https://malo.com/" } })).status === 400, "rechaza direcciones ajenas");
  assert((await call("PUT", "/push", fran.token, { subscription: device(1), welcome: true })).body.delivered === true && sent.pop()!.message.type === "activado", "al activarlos manda uno de prueba");

  // Mediodía argentino, con dos partidos por delante ese día y uno al siguiente a la tarde.
  const noon = new Date(Math.ceil(Date.now() / DAY) * DAY + 15 * 3_600_000);
  const after = (hours: number) => new Date(noon.getTime() + hours * 3_600_000);
  await db.query("DELETE FROM picks");
  await db.query("DELETE FROM matches WHERE kickoff > now()");
  const put = (id: number, hours: number) =>
    db.query("INSERT INTO matches (id, league, kickoff, home, away) VALUES ($1, 'premier-league', $2, $3, 'Visita')", [id, after(hours).toISOString(), `Local ${id}`]);
  const remindAt = async (hours: number) => {
    sent.length = 0;
    await sendReminders(after(hours));
    return sent.map((x) => `${x.message.count} ${x.message.home}`).join();
  };
  // La fuente ya se leyó recién, así que estos partidos no se pisan.
  await put(801, 3);
  await put(802, 9);
  await put(803, 26);
  assert((await remindAt(-9)) === "", "de madrugada no avisa");
  assert((await remindAt(0)) === "2 Local 801" && sent[0].message.code === fran.code && sent[0].ttl === 3 * 3600, "avisa los partidos sin pronosticar de las próximas horas");
  assert((await remindAt(2)) === "" && (await remindAt(8.5)) === "", "no repite un partido ya avisado");
  assert((await remindAt(23)) === "1 Local 803", "al día siguiente avisa los nuevos");
  await put(804, 32);
  assert((await remindAt(24)) === "", "deja pasar varias horas entre un aviso y otro");
  await call("PUT", "/picks", fran.token, { picks: [{ matchId: 804, home: 1, away: 0 }] });
  assert((await remindAt(31.5)) === "", "con todo pronosticado no avisa");
  await call("PUT", "/picks", fran.token, { picks: [{ matchId: 804, home: null }] });
  await db.query("UPDATE push_subscriptions SET reminded_at = NULL, reminded_until = NULL");
  failWith = 500;
  await remindAt(23);
  failWith = 0;
  assert((await remindAt(24)) === "2 Local 803", "si el envío falla, lo intenta la próxima vez");
  await db.query("UPDATE push_subscriptions SET reminded_at = NULL, reminded_until = NULL");
  failWith = 410;
  await remindAt(23);
  failWith = 0;
  const devices = async () => (await db.query("SELECT 1 FROM push_subscriptions")).rows.length;
  assert((await devices()) === 0, "olvida el celular que ya no recibe avisos");
  for (let n = 1; n <= 12; n++) await call("PUT", "/push", fran.token, { subscription: device(n) });
  assert((await devices()) === 10, "guarda hasta diez dispositivos por persona");
  await call("DELETE", "/push", fran.token, { endpoint: device(12).endpoint });
  assert((await devices()) === 9, "se pueden desactivar");
  assert((await call("POST", "/push/remind")).status === 200, "la tarea programada puede llamarlo sin clave");
  await call("DELETE", "/me", fran.token);
  assert((await devices()) === 0, "al borrar los datos se borran también los avisos");
  useSender(null);

  // --- Temporada anterior ---
  const past = (await db.query<{ key: string; matches: any[] }>("SELECT * FROM past_seasons")).rows;
  assert(past.length === 1 && past[0].matches[0].id === 9001, "guarda la temporada anterior en la base");
  clearCache();
  const refreshed = await (await fetch(`${base}/api/leagues/premier-league/predictions`)).json() as any;
  assert(refreshed.historicalMatchesUsed === 71 && pastRequests === 1, "y la reutiliza sin volver a pedirla");

  // --- Abuso ---
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await call("POST", "/groups", undefined, {}, "9.9.9.9")).status;
  assert(last === 429, "limita la creación de grupos por visitante");
  assert((await call("POST", "/groups", undefined, {}, "8.8.8.8")).status === 400, "sin afectar a los demás");

  server.close();
  provider.close();
  await db.close();
  console.log("\nPruebas del Prode con amigos finalizadas.");
}

main();
