import { createHash, randomBytes, randomInt } from "node:crypto";
import { LeagueDataset, availableLeagues, getEvaluations, getLeagueDataset } from "../services/dataProvider";
import { isFootballDataAvailable } from "../services/footballDataClient";
import { bestScorePick, predictMatch } from "../services/predictionEngine";
import { Fixture, TeamStats } from "../types";
import { Database, getDatabase } from "./database";
import { Score, pointsFor, rank } from "./scoring";

export class GroupError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const MAX_MEMBERS = 50;
const MAX_GROUPS_PER_PLAYER = 10;
/** Tope diario entre todos los visitantes: cuida la base gratuita. */
const MAX_NEW_GROUPS_PER_DAY = 200;
const RECENT_DAYS = 7;
const RECENT_MATCHES = 40;

export interface Player {
  id: number;
  name: string;
}

// ---------- Datos de entrada ----------

function cleanName(value: unknown, what: string, min: number, max: number): string {
  // Sin caracteres de control ni invisibles, que permitirían imitar el nombre de otro.
  const name = typeof value === "string" ? value.normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim() : "";
  if ([...name].length < min || [...name].length > max) {
    throw new GroupError(400, `${what} tiene que tener entre ${min} y ${max} caracteres`);
  }
  return name;
}

const playerName = (value: unknown) => cleanName(value, "Tu nombre", 2, 20);
const sameName = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

function cleanLeagues(value: unknown): string[] {
  const allowed = new Set(availableLeagues().map((l) => l.slug));
  const leagues = Array.isArray(value) ? [...new Set(value)].filter((v): v is string => allowed.has(v as string)) : [];
  if (leagues.length === 0) throw new GroupError(400, "Elegí al menos una competición");
  return leagues;
}

// ---------- Jugadores ----------

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** El token es la única credencial: se entrega una vez y en la base queda solo su hash. */
async function createPlayer(db: Database, name: string): Promise<{ player: Player; token: string }> {
  const token = randomBytes(24).toString("base64url");
  const { rows } = await db.query<{ id: number }>("INSERT INTO players (name, token_hash) VALUES ($1, $2) RETURNING id", [
    name,
    hash(token),
  ]);
  return { player: { id: Number(rows[0].id), name }, token };
}

export async function findPlayer(token: string | undefined): Promise<Player | null> {
  if (!token || token.length > 100) return null;
  const db = await getDatabase();
  const { rows } = await db.query<Player>("SELECT id, name FROM players WHERE token_hash = $1", [hash(token)]);
  return rows[0] ? { id: Number(rows[0].id), name: rows[0].name } : null;
}

export async function deletePlayer(player: Player): Promise<void> {
  const db = await getDatabase();
  const { rows } = await db.query<{ code: string }>(
    "SELECT g.code FROM members m JOIN groups g ON g.id = m.group_id WHERE m.player_id = $1",
    [player.id]
  );
  for (const { code } of rows) await removeMember(player, code, player.id);
  await db.query("DELETE FROM players WHERE id = $1", [player.id]);
}

// ---------- Grupos ----------

interface GroupRow {
  id: number;
  code: string;
  name: string;
  leagues: string[];
  owner_id: number;
  created_at: Date | string;
}

const CODE_LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () => Array.from({ length: 10 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

async function findGroup(db: Database, code: string): Promise<GroupRow> {
  const { rows } = await db.query<GroupRow>("SELECT * FROM groups WHERE code = $1", [code.toLowerCase()]);
  if (!rows[0]) throw new GroupError(404, "No existe ningún grupo con ese enlace");
  return { ...rows[0], id: Number(rows[0].id), owner_id: Number(rows[0].owner_id) };
}

async function membersOf(db: Database, groupId: number): Promise<Player[]> {
  const { rows } = await db.query<Player>(
    "SELECT p.id, p.name FROM members m JOIN players p ON p.id = m.player_id WHERE m.group_id = $1 ORDER BY m.joined_at, p.id",
    [groupId]
  );
  return rows.map((r) => ({ id: Number(r.id), name: r.name }));
}

async function checkGroupCount(db: Database, player: Player) {
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM members WHERE player_id = $1", [player.id]);
  if (rows[0].n >= MAX_GROUPS_PER_PLAYER) throw new GroupError(409, `Podés estar en hasta ${MAX_GROUPS_PER_PLAYER} grupos`);
}

export async function createGroup(player: Player | null, body: { name?: unknown; leagues?: unknown; playerName?: unknown }) {
  const name = cleanName(body.name, "El nombre del grupo", 3, 40);
  const leagues = cleanLeagues(body.leagues);
  const ownName = player ? null : playerName(body.playerName);
  const db = await getDatabase();
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM groups WHERE created_at > now() - interval '1 day'");
  if (rows[0].n >= MAX_NEW_GROUPS_PER_DAY) throw new GroupError(429, "Hoy ya se crearon demasiados grupos. Probá mañana");
  if (player) await checkGroupCount(db, player);

  const created = player ? { player, token: undefined } : await createPlayer(db, ownName!);
  const code = newCode();
  await db.query(
    `WITH g AS (INSERT INTO groups (code, name, leagues, owner_id) VALUES ($1, $2, $3, $4) RETURNING id)
     INSERT INTO members (group_id, player_id) SELECT id, $4 FROM g`,
    [code, name, leagues, created.player.id]
  );
  return { code, token: created.token };
}

/** Lo que ve quien abre una invitación, antes de sumarse. */
export async function previewGroup(code: string) {
  const db = await getDatabase();
  const group = await findGroup(db, code);
  return { code: group.code, name: group.name, leagues: group.leagues, members: (await membersOf(db, group.id)).length };
}

export async function joinGroup(player: Player | null, code: string, body: { playerName?: unknown }) {
  const db = await getDatabase();
  const group = await findGroup(db, code);
  const members = await membersOf(db, group.id);
  if (player && members.some((m) => m.id === player.id)) return { code: group.code };
  if (members.length >= MAX_MEMBERS) throw new GroupError(409, `El grupo ya tiene ${MAX_MEMBERS} participantes`);
  const name = player?.name ?? playerName(body.playerName);
  if (sameName(name, "El modelo") || members.some((m) => sameName(m.name, name))) {
    throw new GroupError(409, `Ya hay alguien llamado ${name} en el grupo. Usá otro nombre`);
  }
  if (player) await checkGroupCount(db, player);
  const joined = player ? { player, token: undefined } : await createPlayer(db, name);
  await db.query("INSERT INTO members (group_id, player_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [group.id, joined.player.id]);
  return { code: group.code, token: joined.token };
}

/** Cada uno puede irse; quien creó el grupo puede además sacar a otros. */
export async function removeMember(player: Player, code: string, memberId: number) {
  const db = await getDatabase();
  const group = await findGroup(db, code);
  if (memberId !== player.id && group.owner_id !== player.id) {
    throw new GroupError(403, "Solo quien creó el grupo puede sacar participantes");
  }
  await db.query("DELETE FROM members WHERE group_id = $1 AND player_id = $2", [group.id, memberId]);
  if (memberId !== group.owner_id) return;
  const [next] = await membersOf(db, group.id);
  if (next) await db.query("UPDATE groups SET owner_id = $1 WHERE id = $2", [next.id, group.id]);
  else await db.query("DELETE FROM groups WHERE id = $1", [group.id]);
}

/** Lo borra para todos. Los pronósticos son de cada jugador y sirven para sus otros grupos: se conservan. */
export async function deleteGroup(player: Player, code: string) {
  const db = await getDatabase();
  const group = await findGroup(db, code);
  if (group.owner_id !== player.id) throw new GroupError(403, "Solo quien administra el grupo puede eliminarlo");
  await db.query("DELETE FROM groups WHERE id = $1 AND owner_id = $2", [group.id, player.id]);
}

/** Con cuánta anticipación se avisa que falta un pronóstico. */
const REMINDER_HOURS = 48;
const SYNC_WAIT_MS = 3000;

export async function listGroups(player: Player) {
  const db = await getDatabase();
  const { rows } = await db.query<{ code: string; name: string; leagues: string[]; members: number }>(
    `SELECT g.code, g.name, g.leagues, (SELECT count(*)::int FROM members x WHERE x.group_id = g.id) AS members
     FROM members m JOIN groups g ON g.id = m.group_id WHERE m.player_id = $1 ORDER BY m.joined_at DESC`,
    [player.id]
  );
  // Pone al día el calendario, pero sin demorar la respuesta: si tarda, vale lo guardado.
  const leagues = [...new Set(rows.flatMap((g) => g.leagues))];
  await Promise.race([syncLeagues(db, leagues), new Promise((ok) => setTimeout(ok, SYNC_WAIT_MS).unref())]);

  const missing = (
    await db.query<{ code: string; id: number; kickoff: Date | string; home: string; away: string }>(
      `SELECT g.code, t.id, t.kickoff, t.home, t.away
       FROM members m
       JOIN groups g ON g.id = m.group_id
       JOIN matches t ON t.league = ANY(g.leagues)
       WHERE m.player_id = $1 AND t.kickoff > now() AND t.kickoff < now() + make_interval(hours => $2)
         AND NOT EXISTS (SELECT 1 FROM picks p WHERE p.player_id = m.player_id AND p.match_id = t.id)
       ORDER BY t.kickoff, t.id, m.joined_at DESC`,
      [player.id, REMINDER_HOURS]
    )
  ).rows;
  const first = missing[0];
  return {
    player,
    groups: rows.map((g) => ({ ...g, pending: missing.filter((m) => m.code === g.code).length })),
    // Un pronóstico vale para todos los grupos: cada partido cuenta una sola vez.
    pending: first
      ? {
          count: new Set(missing.map((m) => Number(m.id))).size,
          code: first.code,
          next: { home: first.home, away: first.away, date: iso(first.kickoff) },
        }
      : null,
  };
}

// ---------- Partidos ----------

const noStats = (id: number, name: string, leagueSlug: string): TeamStats => ({
  teamId: id,
  teamName: name,
  leagueSlug,
  homeMatchesPlayed: 0,
  awayMatchesPlayed: 0,
  goalsScoredHome: 0,
  goalsConcededHome: 0,
  goalsScoredAway: 0,
  goalsConcededAway: 0,
  form: [],
});

function modelPick(fixture: Fixture, dataset: LeagueDataset): Score {
  const stats = (t: Fixture["homeTeam"]) =>
    dataset.statsByTeamId.get(t.id) ?? noStats(t.id, t.name, fixture.leagueSlug);
  const p = predictMatch(fixture, stats(fixture.homeTeam), stats(fixture.awayTeam), dataset.averages, dataset.source);
  return bestScorePick(p.homeExpectedGoals, p.awayExpectedGoals);
}

/** Cada fuente numera los partidos a su manera: el Prode usa siempre la misma. */
const expectedSource = () => (isFootballDataAvailable() ? "football-data" : "openfootball");

let synced = new WeakSet<LeagueDataset>();

/** Solo para pruebas. */
export const resetSync = () => {
  synced = new WeakSet();
};

/** Guarda calendario, resultados y pronósticos del modelo. Se repite solo cuando hay datos nuevos. */
async function syncLeague(db: Database, league: string): Promise<void> {
  const dataset = await getLeagueDataset(league);
  if (dataset.source !== expectedSource() || synced.has(dataset)) return;

  const played = getEvaluations(league, dataset).slice(-60);
  const rows = [
    ...played.map(({ match: m, best }) => ({
      id: m.id, kickoff: m.date, tbd: false, home: m.homeTeam.name, away: m.awayTeam.name,
      homeGoals: m.homeGoals as number | null, awayGoals: m.awayGoals as number | null, model: best ?? null,
    })),
    ...dataset.fixtures.map((f) => ({
      id: f.id, kickoff: f.date, tbd: Boolean(f.timeTbd), home: f.homeTeam.name, away: f.awayTeam.name,
      homeGoals: null, awayGoals: null, model: modelPick(f, dataset) as Score | null,
    })),
  ];
  if (rows.length === 0) return;
  // El pronóstico del modelo queda fijo cuando empieza el partido, igual que el de los demás.
  await db.query(
    `INSERT INTO matches (id, league, kickoff, time_tbd, home, away, home_goals, away_goals, model_home, model_away)
     SELECT id, $1, kickoff, tbd, home, away, hg, ag, mh, ma
     FROM unnest($2::bigint[], $3::timestamptz[], $4::boolean[], $5::text[], $6::text[], $7::int[], $8::int[], $9::int[], $10::int[])
       AS t(id, kickoff, tbd, home, away, hg, ag, mh, ma)
     ON CONFLICT (id) DO UPDATE SET
       kickoff = excluded.kickoff, time_tbd = excluded.time_tbd, home = excluded.home, away = excluded.away,
       home_goals = COALESCE(excluded.home_goals, matches.home_goals),
       away_goals = COALESCE(excluded.away_goals, matches.away_goals),
       model_home = CASE WHEN excluded.kickoff > now() THEN excluded.model_home ELSE COALESCE(matches.model_home, excluded.model_home) END,
       model_away = CASE WHEN excluded.kickoff > now() THEN excluded.model_away ELSE COALESCE(matches.model_away, excluded.model_away) END`,
    [
      league,
      rows.map((r) => r.id),
      rows.map((r) => r.kickoff),
      rows.map((r) => r.tbd),
      rows.map((r) => r.home),
      rows.map((r) => r.away),
      rows.map((r) => r.homeGoals),
      rows.map((r) => r.awayGoals),
      rows.map((r) => r.model?.home ?? null),
      rows.map((r) => r.model?.away ?? null),
    ]
  );
  synced.add(dataset);
}

/** Si una competición falla, el grupo se muestra igual con lo guardado. */
async function syncLeagues(db: Database, leagues: string[]) {
  await Promise.all(
    leagues.map((league) =>
      syncLeague(db, league).catch((err: Error) => console.warn(`[prode] ${league} sin actualizar: ${err.message}`))
    )
  );
}

interface MatchRow {
  id: number;
  league: string;
  kickoff: Date | string;
  time_tbd: boolean;
  home: string;
  away: string;
  home_goals: number | null;
  away_goals: number | null;
  model_home: number | null;
  model_away: number | null;
  started: boolean;
}

const iso = (value: Date | string) => new Date(value).toISOString();
const score = (home: number | null, away: number | null): Score | null =>
  home === null || away === null ? null : { home, away };

export async function getGroup(player: Player, code: string) {
  const db = await getDatabase();
  const group = await findGroup(db, code);
  const members = await membersOf(db, group.id);
  if (!members.some((m) => m.id === player.id)) throw new GroupError(403, "No estás en este grupo");
  await syncLeagues(db, group.leagues);

  // Cuentan los partidos que empezaron después de crear el grupo.
  const matches = (
    await db.query<MatchRow>(
      "SELECT *, kickoff <= now() AS started FROM matches WHERE league = ANY($1) AND kickoff >= $2 ORDER BY kickoff, id",
      [group.leagues, iso(group.created_at)]
    )
  ).rows.map((m) => ({ ...m, id: Number(m.id) }));
  const picks = (
    await db.query<{ player_id: number; match_id: number; home: number; away: number }>(
      "SELECT player_id, match_id, home, away FROM picks WHERE player_id = ANY($1::bigint[]) AND match_id = ANY($2::bigint[])",
      [members.map((m) => m.id), matches.map((m) => m.id)]
    )
  ).rows;
  const picksByMatch = new Map<number, Map<number, Score>>();
  for (const p of picks) {
    const id = Number(p.match_id);
    if (!picksByMatch.has(id)) picksByMatch.set(id, new Map());
    picksByMatch.get(id)!.set(Number(p.player_id), { home: p.home, away: p.away });
  }

  const standings = (since: number) => {
    const finished = matches.filter((m) => score(m.home_goals, m.away_goals) && Date.parse(iso(m.kickoff)) >= since);
    const total = (id: number | "modelo", name: string, pickOf: (m: MatchRow) => Score | null | undefined) => {
      const row = { id, name, points: 0, exact: 0, played: 0 };
      for (const m of finished) {
        const pick = pickOf(m);
        if (!pick) continue;
        const points = pointsFor(pick, score(m.home_goals, m.away_goals)!);
        row.points += points;
        row.exact += points === 3 ? 1 : 0;
        row.played++;
      }
      return row;
    };
    return rank([
      ...members.map((p) => total(p.id, p.name, (m) => picksByMatch.get(m.id)?.get(p.id))),
      total("modelo", "El modelo", (m) => score(m.model_home, m.model_away)),
    ]);
  };

  const base = (m: MatchRow) => ({
    id: m.id,
    league: m.league,
    date: iso(m.kickoff),
    timeTbd: m.time_tbd,
    home: m.home,
    away: m.away,
    model: score(m.model_home, m.model_away),
  });

  return {
    group: { code: group.code, name: group.name, leagues: group.leagues, ownerId: group.owner_id, createdAt: iso(group.created_at) },
    me: player,
    standings: { general: standings(0), semana: standings(Date.now() - RECENT_DAYS * 86_400_000) },
    // De los partidos por jugar solo se informa cuántos pronosticaron, nunca qué.
    upcoming: matches
      .filter((m) => !m.started)
      .map((m) => ({
        ...base(m),
        pick: picksByMatch.get(m.id)?.get(player.id) ?? null,
        picked: picksByMatch.get(m.id)?.size ?? 0,
      })),
    started: matches
      .filter((m) => m.started)
      .slice(-RECENT_MATCHES)
      .reverse()
      .map((m) => {
        const result = score(m.home_goals, m.away_goals);
        const entry = (id: number | "modelo", name: string, pick: Score | null) => ({
          id,
          name,
          pick,
          points: pick && result ? pointsFor(pick, result) : null,
        });
        return {
          ...base(m),
          result,
          picks: [
            ...members.map((p) => entry(p.id, p.name, picksByMatch.get(m.id)?.get(p.id) ?? null)),
            entry("modelo", "El modelo", score(m.model_home, m.model_away)),
          ],
        };
      }),
  };
}

const isGoals = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 20;

/**
 * Guarda pronósticos; `home: null` borra uno. La base compara con su propio
 * reloj, así que no se puede cargar nada una vez empezado el partido.
 */
export async function savePicks(player: Player, body: { picks?: unknown }) {
  const input = Array.isArray(body.picks) ? body.picks : [];
  if (input.length === 0 || input.length > 100) throw new GroupError(400, "No hay pronósticos para guardar");
  const parsed = new Map<number, Score | null>();
  for (const p of input as Record<string, unknown>[]) {
    if (!p || !Number.isSafeInteger(p.matchId)) throw new GroupError(400, "Pronóstico inválido");
    if (p.home === null) parsed.set(p.matchId as number, null);
    else if (isGoals(p.home) && isGoals(p.away)) parsed.set(p.matchId as number, { home: p.home, away: p.away });
    else throw new GroupError(400, "Los goles van de 0 a 20");
  }
  const db = await getDatabase();
  const set = [...parsed].filter((e): e is [number, Score] => e[1] !== null);
  const clear = [...parsed].filter((e) => e[1] === null).map(([id]) => id);
  const saved: number[] = [];
  if (set.length > 0) {
    const { rows } = await db.query<{ match_id: number }>(
      `INSERT INTO picks (player_id, match_id, home, away)
       SELECT $1, m.id, t.home, t.away
       FROM unnest($2::bigint[], $3::int[], $4::int[]) AS t(id, home, away)
       JOIN matches m ON m.id = t.id AND m.kickoff > now()
       WHERE EXISTS (SELECT 1 FROM members x JOIN groups g ON g.id = x.group_id WHERE x.player_id = $1 AND m.league = ANY(g.leagues))
       ON CONFLICT (player_id, match_id) DO UPDATE SET home = excluded.home, away = excluded.away, updated_at = now()
       RETURNING match_id`,
      [player.id, set.map(([id]) => id), set.map(([, s]) => s.home), set.map(([, s]) => s.away)]
    );
    saved.push(...rows.map((r) => Number(r.match_id)));
  }
  if (clear.length > 0) {
    const { rows } = await db.query<{ match_id: number }>(
      `DELETE FROM picks USING matches m
       WHERE picks.player_id = $1 AND picks.match_id = ANY($2::bigint[]) AND m.id = picks.match_id AND m.kickoff > now()
       RETURNING picks.match_id`,
      [player.id, clear]
    );
    saved.push(...rows.map((r) => Number(r.match_id)));
  }
  if (saved.length === 0 && set.length > 0) throw new GroupError(409, "Ese partido ya empezó: el pronóstico quedó cerrado");
  return { saved };
}
