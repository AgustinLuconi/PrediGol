import { isIP } from "node:net";
import webpush from "web-push";
import { Database, getDatabase } from "./database";
import { GroupError, Player, syncLeagues } from "./service";

/**
 * Avisos en el celular de los pronósticos que faltan (Web Push, gratis y sin
 * cuentas). El servidor gratuito se duerme: una tarea de GitHub
 * (.github/workflows/avisos.yml) lo despierta varias veces por día y llama a
 * `sendReminders`, que decide a quién avisarle.
 */

/** Partidos que entran en un aviso. A la noche alcanza a los de la mañana siguiente. */
const WINDOW_HOURS = 14;
/** Entre un aviso y otro: como mucho, uno a la mañana y otro a la noche. */
const GAP_HOURS = 8;
/** Nadie quiere que le suene el celular de madrugada. Hora argentina (UTC-3). */
const isReasonableHour = (now: Date) => {
  const hour = (now.getUTCHours() + 21) % 24;
  return hour >= 9 && hour < 23;
};
const MAX_DEVICES = 10;
const SEND_TIMEOUT_MS = 10_000;
const PARALLEL = 10;

interface Subscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Lo que recibe `client/public/sw.js`, que arma el texto con la hora de cada celular. */
type Message =
  | { type: "activado" }
  | { type: "faltan"; count: number; code: string; home: string; away: string; date: string; timeTbd: boolean };

type Sender = (to: Subscription, message: Message, ttlSeconds: number) => Promise<void>;

// ---------- Envío ----------

let keys: { db: Database; value: Promise<{ publicKey: string; privateKey: string }> } | null = null;

/** Identifican a esta app ante los servicios de avisos. Se crean solas y quedan en la base: si cambian, hay que volver a activar los avisos. */
async function vapidKeys() {
  const db = await getDatabase();
  if (keys?.db !== db) {
    const value = (async () => {
      const fresh = webpush.generateVAPIDKeys();
      await db.query("INSERT INTO settings (key, value) VALUES ('vapid', $1::jsonb) ON CONFLICT (key) DO NOTHING", [JSON.stringify(fresh)]);
      return (await db.query<{ value: typeof fresh }>("SELECT value FROM settings WHERE key = 'vapid'")).rows[0].value;
    })();
    keys = { db, value };
    value.catch(() => (keys = null));
  }
  return keys.value;
}

export const publicKey = async () => ({ key: (await vapidKeys()).publicKey });

const contact = () => {
  const url = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "";
  return url.startsWith("https://") ? url : "https://github.com/AgustinLuconi/PrediGol";
};

const pushTo: Sender = async ({ endpoint, p256dh, auth }, message, ttlSeconds) => {
  await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), {
    vapidDetails: { subject: contact(), ...(await vapidKeys()) },
    TTL: ttlSeconds,
    timeout: SEND_TIMEOUT_MS,
  });
};
let send = pushTo;

/** Solo para pruebas. */
export const useSender = (sender: Sender | null) => {
  send = sender ?? pushTo;
};

/** Devuelve si llegó. El celular que ya no existe o quitó el permiso se borra. */
async function deliver(db: Database, to: Subscription, message: Message, ttlSeconds: number): Promise<boolean> {
  try {
    await send(to, message, ttlSeconds);
    return true;
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) await db.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [to.endpoint]);
    else console.warn(`[avisos] no se pudo enviar a ${new URL(to.endpoint).hostname}: ${status ?? (err as Error).message}`);
    return false;
  }
}

// ---------- Activar y desactivar ----------

/** El servidor le escribe a la dirección que manda el navegador: solo se aceptan los servicios de avisos conocidos. */
const PUSH_HOSTS = ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

export function isPushService(endpoint: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(endpoint);
    return (
      protocol === "https:" && port === "" && username === "" && !isIP(hostname) &&
      PUSH_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`))
    );
  } catch {
    return false;
  }
}

const isKey = (value: unknown, bytes: number): value is string =>
  typeof value === "string" && /^[\w-]+={0,2}$/.test(value) && Buffer.from(value, "base64url").length === bytes;

export async function subscribe(player: Player, body: { subscription?: any; welcome?: unknown }) {
  const { endpoint, keys: { p256dh, auth } = {} as any } = body.subscription ?? {};
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !isPushService(endpoint) || !isKey(p256dh, 65) || !isKey(auth, 16)) {
    throw new GroupError(400, "Este navegador no permite recibir avisos");
  }
  const db = await getDatabase();
  await db.query(
    `INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET player_id = excluded.player_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    [endpoint, player.id, p256dh, auth]
  );
  await db.query(
    `DELETE FROM push_subscriptions WHERE player_id = $1 AND endpoint NOT IN (
       SELECT endpoint FROM push_subscriptions WHERE player_id = $1 ORDER BY created_at DESC, endpoint LIMIT $2)`,
    [player.id, MAX_DEVICES]
  );
  // Un aviso de prueba en el momento: así se sabe que funciona sin esperar a un partido.
  const delivered = body.welcome === true ? await deliver(db, { endpoint, p256dh, auth }, { type: "activado" }, 300) : undefined;
  return { delivered };
}

export async function unsubscribe(player: Player, body: { endpoint?: unknown }) {
  const db = await getDatabase();
  await db.query("DELETE FROM push_subscriptions WHERE endpoint = $1 AND player_id = $2", [String(body.endpoint ?? ""), player.id]);
}

// ---------- Avisar ----------

let running: Promise<void> | null = null;

/**
 * Avisa a quien le falten pronósticos. Cada partido se avisa una sola vez por
 * celular, así que llamarla de más no hace nada: por eso no necesita clave.
 */
export function sendReminders(now = new Date()): Promise<void> {
  running ??= remind(now).finally(() => (running = null));
  return running;
}

async function remind(now: Date) {
  if (!isReasonableHour(now)) return;
  const db = await getDatabase();
  const { rows: leagues } = await db.query<{ league: string }>(
    `SELECT DISTINCT unnest(g.leagues) AS league FROM push_subscriptions s
     JOIN members m ON m.player_id = s.player_id JOIN groups g ON g.id = m.group_id`
  );
  if (leagues.length === 0) return;
  await syncLeagues(db, leagues.map((l) => l.league));

  const { rows } = await db.query<
    Subscription & { count: number; last: Date | string; first: { code: string; home: string; away: string; kickoff: string; tbd: boolean } }
  >(
    `SELECT s.endpoint, s.p256dh, s.auth, count(DISTINCT t.id)::int AS count, max(t.kickoff) AS last,
       (array_agg(json_build_object('code', g.code, 'home', t.home, 'away', t.away, 'kickoff', t.kickoff, 'tbd', t.time_tbd)
         ORDER BY t.kickoff, t.id, m.joined_at DESC))[1] AS first
     FROM push_subscriptions s
     JOIN members m ON m.player_id = s.player_id
     JOIN groups g ON g.id = m.group_id
     JOIN matches t ON t.league = ANY(g.leagues)
     WHERE t.kickoff > $1::timestamptz AND t.kickoff < $1::timestamptz + make_interval(hours => $2)
       AND t.home_goals IS NULL
       AND (s.reminded_at IS NULL OR s.reminded_at < $1::timestamptz - make_interval(hours => $3))
       AND NOT EXISTS (SELECT 1 FROM picks p WHERE p.player_id = s.player_id AND p.match_id = t.id)
     GROUP BY s.endpoint
     HAVING s.reminded_until IS NULL OR max(t.kickoff) > s.reminded_until`,
    [now.toISOString(), WINDOW_HOURS, GAP_HOURS]
  );
  let sent = 0;
  for (let i = 0; i < rows.length; i += PARALLEL) {
    await Promise.all(
      rows.slice(i, i + PARALLEL).map(async ({ count, last, first, ...to }) => {
        const date = new Date(first.kickoff);
        const message: Message = { type: "faltan", count, code: first.code, home: first.home, away: first.away, date: date.toISOString(), timeTbd: first.tbd };
        // Si el celular está apagado, el aviso vale hasta que empieza el partido.
        if (!(await deliver(db, to, message, Math.max(60, Math.round((date.getTime() - now.getTime()) / 1000))))) return;
        sent++;
        await db.query("UPDATE push_subscriptions SET reminded_at = $2, reminded_until = $3 WHERE endpoint = $1", [
          to.endpoint,
          now.toISOString(),
          new Date(last).toISOString(),
        ]);
      })
    );
  }
  console.log(`[avisos] enviados: ${sent} de ${rows.length}`);
}
