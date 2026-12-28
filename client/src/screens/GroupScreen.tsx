import { FormEvent, useEffect, useRef, useState } from "react";
import {
  GroupDetail,
  ParticipantId,
  Round,
  Score,
  StartedMatch,
  UpcomingMatch,
  chooseJoker,
  deleteGroup,
  getGroup,
  joinGroup,
  leaveGroup,
  previewGroup,
  savePicks,
} from "../api/groups";
import { getAllPredictions } from "../api/client";
import Evolution from "../components/Evolution";
import ErrorBanner from "../components/ErrorBanner";
import { CopyButton, FormError, TextField, primaryButton, secondaryButton } from "../components/Field";
import Flag from "../components/Flag";
import JokerSettings from "../components/JokerSettings";
import Medals from "../components/Medals";
import PersonalLink, { inviteLink } from "../components/PersonalLink";
import ScoreInput from "../components/ScoreInput";
import PushSettings from "../components/PushSettings";
import RoundPicker, { points, roundDays, winnersText } from "../components/RoundPicker";
import ScreenTitle from "../components/ScreenTitle";
import Segmented from "../components/Segmented";
import { TeamsSkeleton } from "../components/Skeletons";
import { setToken, usePicks, useToken } from "../hooks/storage";
import { useFlip } from "../hooks/useFlip";
import { useResource } from "../hooks/useResource";
import { href, navigate } from "../hooks/useRoute";
import { LeagueConfig } from "../types";
import { formatDay, formatShortDay, kickoffTime } from "../utils/format";
import { buildScoreMatrix, likelyScoreFor } from "../utils/scoreMatrix";

type Tab = "tabla" | "pronosticar" | "jugados";

const TABS: { value: Tab; label: string }[] = [
  { value: "pronosticar", label: "Pronosticar" },
  { value: "tabla", label: "Tabla" },
  { value: "jugados", label: "Jugados" },
];

export default function GroupScreen({ code, leagues }: { code: string; leagues: LeagueConfig[] }) {
  const token = useToken();
  const { data, error, reload } = useResource(`grupo:${code}:${token}`, async () => {
    if (!token) return null;
    return getGroup(code);
  });
  const [tab, setTab] = useState<Tab>("pronosticar");
  const [welcome, setWelcome] = useState(false);

  const back = (
    <a href={href({ screen: "grupos" })} className="mb-4 inline-flex h-11 items-center font-semibold text-suave underline-offset-4 hover:text-tinta hover:underline">
      Tus grupos
    </a>
  );
  // Sin jugador, o con uno que no está en el grupo: es una invitación.
  if (!token || error?.status === 401 || error?.status === 403) {
    return (
      <Invitation
        code={code}
        leagues={leagues}
        named={Boolean(token) && error?.status === 403}
        onJoined={() => {
          setWelcome(true);
          void reload();
        }}
      />
    );
  }
  if (error && (!data || error.status === 404)) {
    return (
      <>
        {back}
        {error.status === 404 ? <ScreenTitle detail="Puede que lo hayan eliminado, o que el enlace esté incompleto. Si te invitaron, pedí que te lo manden de nuevo.">{error.message}</ScreenTitle> : <ErrorBanner message={error.message} onRetry={reload} />}
      </>
    );
  }
  if (!data) return <TeamsSkeleton />;

  const { group, me } = data;
  const alone = data.standings.length === 2;
  const link = inviteLink(group.code);
  const message = `Sumate a "${group.name}" en PrediGol y pronosticá los partidos con nosotros: ${link}`;

  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h2 className="ancha text-[1.75rem] leading-tight [overflow-wrap:anywhere] sm:text-4xl">{group.name}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-suave">
            {group.leagues.map((slug) => (
              <span key={slug} className="flex items-center gap-2">
                <Flag slug={slug} />
                {leagues.find((l) => l.slug === slug)?.name ?? slug}
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={alone ? `${primaryButton} inline-flex items-center` : secondaryButton}>
            Invitar por WhatsApp
          </a>
          <CopyButton text={link} label="Copiar invitación" className={alone ? `${secondaryButton} !h-12` : secondaryButton} />
        </div>
      </div>

      {(welcome || alone) && (
        <div className="desplegar mb-8">
          <PersonalLink name={me.name} />
        </div>
      )}

      <div className="mb-5">
        <Segmented label="Sección del grupo" options={TABS} value={tab} onChange={setTab} />
      </div>
      {tab === "pronosticar" && <Picks data={data} leagues={leagues} onSaved={reload} />}
      {tab === "tabla" && <Standings data={data} onChanged={reload} />}
      {tab === "jugados" && <Played matches={data.started} me={me.id} />}
    </>
  );
}

function Invitation({ code, leagues, named, onJoined }: { code: string; leagues: LeagueConfig[]; named: boolean; onJoined: () => void }) {
  const { data, error, reload } = useResource(`invitacion:${code}`, () => previewGroup(code));
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  if (error?.status === 404) return <ScreenTitle detail="Puede que lo hayan eliminado, o que el enlace esté incompleto. Si te invitaron, pedí que te lo manden de nuevo.">{error.message}</ScreenTitle>;
  if (error) return <ErrorBanner message={error.message} onRetry={reload} />;
  if (!data) return <TeamsSkeleton />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const joined = await joinGroup(code, named ? undefined : name);
      if (joined.token) setToken(joined.token);
      onJoined();
    } catch (err) {
      setProblem((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="max-w-xl space-y-6">
      <ScreenTitle
        detail={
          <>
            <p>
              {data.members === 1 ? "Ya hay 1 persona jugando" : `Ya hay ${data.members} personas jugando`}. Pronosticás el
              marcador de cada partido: el exacto vale 3 puntos; acertar solo quién gana o el empate, 1.
            </p>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
              {data.leagues.map((slug) => (
                <span key={slug} className="flex items-center gap-2">
                  <Flag slug={slug} />
                  {leagues.find((l) => l.slug === slug)?.name ?? slug}
                </span>
              ))}
            </p>
          </>
        }
      >
        Te invitaron a {data.name}
      </ScreenTitle>
      {!named && (
        <TextField label="Tu nombre" hint="Así te ven los demás en la tabla." value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={20} autoComplete="nickname" required />
      )}
      <FormError>{problem}</FormError>
      <button disabled={busy} className={primaryButton}>
        {busy ? "Entrando" : "Entrar al grupo"}
      </button>
      {!named && (
        <p className="text-sm text-suave">
          ¿Ya jugás desde otro dispositivo? Abrí acá tu enlace personal, así seguís con el mismo nombre. Guardamos solo tu
          nombre y tus pronósticos, y podés borrarlos cuando quieras.
        </p>
      )}
    </form>
  );
}

const SAVE_DELAY_MS = 700;

function Picks({ data, leagues, onSaved }: { data: GroupDetail; leagues: LeagueConfig[]; onSaved: () => Promise<unknown> | void }) {
  const [values, setValues] = useState<Record<number, Score | null>>(() =>
    Object.fromEntries(data.upcoming.map((m) => [m.id, m.pick]))
  );
  const [status, setStatus] = useState<"" | "guardando" | "guardado">("");
  const [error, setError] = useState("");
  const pending = useRef(new Map<number, Score | null>());
  const timer = useRef<number>();
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const solo = usePicks();

  const flush = useRef(async () => {
    window.clearTimeout(timer.current);
    const batch = [...pending.current];
    if (batch.length === 0) return;
    pending.current.clear();
    try {
      const { saved: ids } = await savePicks(batch.map(([matchId, s]) => ({ matchId, home: s?.home ?? null, away: s?.away ?? null })));
      const late = batch.filter(([id, s]) => s && !ids.includes(id));
      if (late.length > 0) setError("Algún partido ya había empezado: ese pronóstico no se guardó.");
      if (pending.current.size === 0) setStatus("guardado");
    } catch (err) {
      // Quedan pendientes: se reintentan con el botón o con el próximo cambio.
      batch.forEach(([id, s]) => pending.current.has(id) || pending.current.set(id, s));
      setStatus("");
      setError((err as Error).message);
    }
    void saved.current();
  });

  // Al salir de la sección no se pierde lo último que se tocó.
  useEffect(() => {
    const save = flush.current;
    const onHide = () => document.visibilityState === "hidden" && void save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void save();
    };
  }, []);

  const change = (entries: [number, Score | null][]) => {
    setValues((v) => ({ ...v, ...Object.fromEntries(entries) }));
    entries.forEach(([id, s]) => pending.current.set(id, s));
    setError("");
    setStatus("guardando");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush.current(), SAVE_DELAY_MS);
  };

  const [jokerBusy, setJokerBusy] = useState(false);
  const toggleJoker = async (m: UpcomingMatch) => {
    setJokerBusy(true);
    setError("");
    try {
      await chooseJoker(data.group.code, m.id, m.joker !== "elegido");
    } catch (err) {
      setError((err as Error).message);
    }
    await onSaved();
    setJokerBusy(false);
  };

  const empty = data.upcoming.filter((m) => !values[m.id]);
  const fromSolo = empty.filter((m) => solo[m.id]);
  const done = data.upcoming.length - empty.length;

  /** Mi Prode guarda L/E/V: se usa el marcador más probable que da ese resultado. */
  const bringSolo = async () => {
    try {
      const slugs = [...new Set(fromSolo.map((m) => m.league))];
      const predictions = (await Promise.all(slugs.map(getAllPredictions))).flatMap((r) => r.predictions);
      change(
        fromSolo.flatMap((m): [number, Score][] => {
          const p = predictions.find((x) => x.fixture.id === m.id)?.prediction;
          return p ? [[m.id, likelyScoreFor(buildScoreMatrix(p.homeExpectedGoals, p.awayExpectedGoals), solo[m.id].outcome)]] : [];
        })
      );
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (data.upcoming.length === 0) {
    return <p className="max-w-prose py-8 text-suave">No hay partidos programados por ahora en las competiciones del grupo. Cuando se publiquen, aparecen acá.</p>;
  }
  return (
    <section aria-label="Pronosticar">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="cifras">
          <strong>{done} de {data.upcoming.length}</strong> pronosticados. Se cierran cuando empieza cada partido.
        </p>
        <p role="status" className="min-h-6 text-[15px] text-suave">
          {status === "guardando" ? "Guardando" : status === "guardado" ? "Guardado" : ""}
        </p>
      </div>
      {error && (
        <div className="mb-3 flex flex-wrap items-center gap-4">
          <FormError>{error}</FormError>
          {pending.current.size > 0 && (
            <button onClick={() => void flush.current()} className={secondaryButton}>
              Reintentar
            </button>
          )}
        </div>
      )}
      <div className="mb-5 flex flex-wrap gap-2">
        {fromSolo.length > 0 && (
          <button onClick={bringSolo} className={secondaryButton}>
            Traer {fromSolo.length} de Mi Prode
          </button>
        )}
        {empty.some((m) => m.model) && (
          <button onClick={() => change(empty.flatMap((m) => (m.model ? [[m.id, m.model]] : [])))} className={secondaryButton}>
            Completar con el modelo
          </button>
        )}
      </div>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-2">
        {data.upcoming.map((m) => (
          <PickRow key={m.id} match={m} many={data.group.leagues.length > 1} league={leagues.find((l) => l.slug === m.league)} value={values[m.id] ?? null} onChange={(s) => change([[m.id, s]])} jokerBusy={jokerBusy} onJoker={() => void toggleJoker(m)} />
        ))}
      </ul>
      <div className="mt-8 max-w-xl">
        <PushSettings offer />
      </div>
    </section>
  );
}

const QUICK_SCORES = [[1, 0], [2, 1], [1, 1], [0, 1], [1, 2]];

function PickRow({ match: m, many, league, value, onChange, jokerBusy, onJoker }: { match: UpcomingMatch; many: boolean; league?: LeagueConfig; value: Score | null; onChange: (value: Score | null) => void; jokerBusy: boolean; onJoker: () => void }) {
  return (
    <li className="border-b border-linea py-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-suave">
          {many && league && <Flag slug={league.slug} />}
          {formatDay(m.date)}, {kickoffTime(m)}
        </p>
        {(m.joker === "elegido" || m.joker === "libre") && (
          <button
            onClick={onJoker}
            disabled={jokerBusy}
            aria-pressed={m.joker === "elegido"}
            aria-label={`Comodín en ${m.home} contra ${m.away}: vale doble`}
            className={`-my-1 h-11 shrink-0 rounded-md px-3 text-sm font-semibold transition-colors ${
              m.joker === "elegido" ? "bg-tinta text-panel" : "text-suave ring-1 ring-inset ring-linea hover:text-tinta"
            }`}
          >
            {m.joker === "elegido" ? "Vale doble" : "Comodín"}
          </button>
        )}
      </div>
      <ScoreInput home={m.home} away={m.away} value={value} onChange={onChange} />
      <div role="group" aria-label="Marcadores frecuentes" className="cifras mt-2 flex gap-1.5">
        {QUICK_SCORES.map(([home, away]) => {
          const on = value?.home === home && value.away === away;
          return (
            <button
              key={`${home}-${away}`}
              onClick={() => onChange({ home, away })}
              aria-pressed={on}
              className={`h-10 min-w-0 flex-1 rounded text-[15px] font-semibold transition-colors ${on ? "bg-tinta text-panel" : "bg-panel text-suave hover:text-tinta"}`}
            >
              {home}-{away}
            </button>
          );
        })}
      </div>
      <p className="cifras mt-2 flex min-h-8 items-center justify-between gap-4 text-sm text-suave">
        <span>
          {m.model && `El modelo: ${m.model.home}-${m.model.away}. `}
          {m.picked > 0 && `${m.picked === 1 ? "1 ya pronosticó" : `${m.picked} ya pronosticaron`}.`}
        </span>
        <span className="flex shrink-0 gap-4">
          <a
            href={href({ screen: "competicion", league: m.league, tab: "partidos", match: m.id })}
            aria-label={`Previa de ${m.home} contra ${m.away}`}
            className="flex h-8 items-center underline underline-offset-4 hover:text-tinta"
          >
            Previa
          </a>
        {value && (
          <button onClick={() => onChange(null)} aria-label={`Borrar el pronóstico de ${m.home} contra ${m.away}`} className="h-8 shrink-0 underline underline-offset-4 hover:text-tinta">
            Borrar
          </button>
        )}
        </span>
      </p>
    </li>
  );
}

type Period = "general" | "fecha";

const PERIODS: { value: Period; label: string }[] = [
  { value: "general", label: "General" },
  { value: "fecha", label: "Por fecha" },
];

/** La tabla en texto, para mandar al grupo de WhatsApp. */
function standingsMessage({ group, standings }: GroupDetail, round?: Round): string {
  const lines = (round?.rows ?? standings).map(
    (r) => `${r.position}. ${r.name}: ${points(r.points)}` + (r.exact > 0 ? ` (${r.exact} ${r.exact === 1 ? "exacto" : "exactos"})` : "")
  );
  const title = `*${group.name}*, ${round ? `fecha ${roundDays(round)}` : "tabla general"}`;
  const headline = round && round.winners.length > 0 ? [`🏆 ${winnersText(round)}`, ""] : [];
  return [title, ...headline, ...lines, "", inviteLink(group.code)].join("\n");
}

type Action = { kind: "salir" } | { kind: "eliminar" } | { kind: "sacar"; id: number; name: string };

function Standings({ data, onChanged }: { data: GroupDetail; onChanged: () => Promise<unknown> | void }) {
  const [period, setPeriod] = useState<Period>("general");
  const [asking, setAsking] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const body = useRef<HTMLTableSectionElement>(null);
  const [roundFrom, setRoundFrom] = useState("");
  // Se recuerda cuál es y no su lugar: al recargar puede haber una fecha nueva.
  const round = period === "fecha" ? data.rounds.find((r) => r.from === roundFrom) ?? data.rounds[0] : undefined;
  const rows = round?.rows ?? data.standings;
  useFlip(body, period + round?.from + rows.map((r) => r.id).join());
  const streakOf = (id: ParticipantId) => (round ? 0 : data.profiles.find((p) => p.id === id)?.streak ?? 0);
  const wins = (id: ParticipantId) => (round ? 0 : data.rounds.filter((r) => r.winners.includes(id as number)).length);
  const isOwner = data.group.ownerId === data.me.id;

  // Con el modelo son dos filas: el grupo sin nadie más se borra al salir, así que solo se ofrece eliminarlo.
  const alone = data.standings.length === 2;

  const ask = (action: Action | null) => {
    setError("");
    setAsking(action);
  };
  const confirm = async () => {
    if (!asking || busy) return;
    setBusy(true);
    try {
      if (asking.kind === "eliminar") await deleteGroup(data.group.code);
      else await leaveGroup(data.group.code, asking.kind === "salir" ? data.me.id : asking.id);
      if (asking.kind !== "sacar") return navigate({ screen: "grupos" }, { replace: true });
      onChanged();
      setAsking(null);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  const copy = asking && confirmation(asking, data.group.name, isOwner);
  const link = "h-11 text-sm text-suave underline underline-offset-4 hover:text-tinta";

  return (
    <section aria-label="Tabla de posiciones" className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {data.rounds.length > 0 && <Segmented variant="filtro" label="Período" options={PERIODS} value={period} onChange={setPeriod} />}
        {rows.some((r) => r.played > 0) && (
          <a
            href={`https://wa.me/?text=${encodeURIComponent(standingsMessage(data, round))}`}
            target="_blank"
            rel="noopener noreferrer"
            className={secondaryButton}
          >
            {round ? "Compartir fecha" : "Compartir tabla"}
          </a>
        )}
      </div>
      {round && <RoundPicker rounds={data.rounds} round={round} onChange={(r) => setRoundFrom(r.from)} />}
      <table className="cifras mt-3 w-full table-fixed overflow-hidden rounded-lg bg-panel">
        <thead>
          <tr className="border-b border-linea text-sm text-suave">
            <th scope="col" className="w-12 py-3 pl-4 text-left font-medium"><span className="sr-only">Puesto</span></th>
            <th scope="col" className="py-3 text-left font-medium">Participante</th>
            <th scope="col" className="w-20 py-3 text-right font-medium">Exactos</th>
            <th scope="col" className="w-20 py-3 pr-4 text-right font-medium">Puntos</th>
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map((r) => (
            <tr key={r.id} data-flip={r.id} className="border-b border-linea last:border-0">
              <td className="py-3 pl-4 text-suave">
                {r.position}
                {!round && Boolean(r.move) && <Move places={r.move!} />}
              </td>
              <td className="py-3">
                <span className={`[overflow-wrap:anywhere] ${r.id === data.me.id ? "font-bold" : ""}`}>{r.name}</span>
                {r.id === data.me.id && <span className="text-suave"> (vos)</span>}
                {wins(r.id) > 0 && (
                  <span className="block text-sm font-semibold">
                    Ganó {wins(r.id)} {wins(r.id) === 1 ? "fecha" : "fechas"}
                  </span>
                )}
                {streakOf(r.id) >= 3 && <span className="block text-sm font-semibold">{streakOf(r.id)} aciertos seguidos</span>}
                {r.id === "modelo" && <span className="block text-sm text-suave">Las predicciones de PrediGol</span>}
                <span className="block text-sm text-suave">
                  {r.played} {r.played === 1 ? "partido" : "partidos"}
                  {isOwner && r.id !== "modelo" && r.id !== data.me.id && (
                    <button onClick={() => ask({ kind: "sacar", id: r.id as number, name: r.name })} aria-label={`Sacar a ${r.name} del grupo`} className="ml-3 underline underline-offset-4 hover:text-tinta">
                      Sacar
                    </button>
                  )}
                </span>
              </td>
              <td className="py-3 text-right">{r.exact}</td>
              <td className="ancha py-3 pr-4 text-right text-xl">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-suave">
        Cuentan los partidos que empiezan después de crear el grupo, con el resultado de los 90 minutos. A igual puntaje,
        gana quien tiene más exactos.{!round && data.rounds.length > 1 && " Las flechas muestran los puestos que ganó o perdió cada uno en la última fecha."}{round && " Cada fecha va de martes a lunes. La gana una persona: el modelo compite, pero no se la lleva."}
      </p>
      {!round && <Evolution rounds={data.rounds} me={data.me.id} standings={data.standings} />}
      {!round && data.rounds.length > 0 && <Medals profiles={data.profiles} standings={data.standings} me={data.me.id} withJoker={data.group.joker.from !== null} />}
      {!round && <JokerSettings group={data.group} isOwner={isOwner} onChanged={onChanged} />}
      {copy ? (
        <div role="group" aria-label={copy.title} className="desplegar mt-6 rounded-lg bg-panel p-4 sm:p-6">
          <p className="font-semibold [overflow-wrap:anywhere]">{copy.title}</p>
          <p className="mt-1 max-w-prose text-suave">{copy.detail}</p>
          <FormError>{error}</FormError>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={confirm} disabled={busy} className={primaryButton}>
              {copy.button}
            </button>
            <button onClick={() => ask(null)} className="h-12 px-4 font-semibold">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-x-6">
          {!(isOwner && alone) && (
            <button onClick={() => ask({ kind: "salir" })} className={link}>
              Salir del grupo
            </button>
          )}
          {isOwner && (
            <button onClick={() => ask({ kind: "eliminar" })} className={link}>
              Eliminar grupo
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Puestos ganados o perdidos desde la fecha anterior. */
function Move({ places }: { places: number }) {
  const up = places > 0;
  return (
    <span className="cifras flex items-center gap-0.5 text-xs">
      <svg viewBox="0 0 10 10" className={`h-2.5 w-2.5 ${up ? "" : "rotate-180"}`} fill="currentColor" aria-hidden>
        <path d="M5 1.5 9.5 8.5h-9z" />
      </svg>
      <span className="sr-only">{up ? "Subió" : "Bajó"} </span>
      {Math.abs(places)}
    </span>
  );
}

function confirmation(action: Action, group: string, isOwner: boolean) {
  if (action.kind === "eliminar") {
    return {
      title: `¿Eliminar ${group}?`,
      detail: "Se borra para todos los participantes, junto con su tabla, y la invitación deja de funcionar. No se puede deshacer. Cada uno conserva sus pronósticos para sus otros grupos.",
      button: "Eliminar grupo",
    };
  }
  if (action.kind === "sacar") {
    return {
      title: `¿Sacar a ${action.name} del grupo?`,
      detail: "Puede volver a entrar con la invitación, y conserva sus pronósticos.",
      button: `Sacar a ${action.name}`,
    };
  }
  return {
    title: "¿Salir del grupo?",
    detail: `El grupo sigue para los demás${isOwner ? ", y pasa a administrarlo quien lleve más tiempo en él" : ""}. Podés volver a entrar con la invitación, y conservás tus pronósticos.`,
    button: "Salir del grupo",
  };
}

function Played({ matches, me }: { matches: StartedMatch[]; me: number }) {
  if (matches.length === 0) {
    return <p className="max-w-prose py-8 text-suave">Todavía no empezó ningún partido desde que se creó el grupo. Cuando arranquen, acá se ven los pronósticos de todos.</p>;
  }
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      {matches.map((m) => (
        <li key={m.id} className="rounded-lg bg-panel p-4 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-suave">{formatShortDay(m.date)}</p>
              <p className="mt-1 font-semibold leading-snug">{m.home}</p>
              <p className="font-semibold leading-snug">{m.away}</p>
            </div>
            <p className="ancha cifras shrink-0 whitespace-nowrap text-3xl leading-none">
              {m.result ? `${m.result.home}-${m.result.away}` : <span className="font-sans text-sm font-normal text-suave">Sin resultado</span>}
            </p>
          </div>
          <ul className="cifras mt-3">
            {[...m.picks]
              .sort((a, b) => (b.points ?? -1) - (a.points ?? -1))
              .map((p) => (
                <li key={p.id} className="flex items-center gap-3 border-t border-linea py-2">
                  <span className={`min-w-0 flex-1 truncate ${p.id === me ? "font-bold" : ""}`}>{p.name}</span>
                  {p.joker && <span className="shrink-0 rounded px-1.5 text-sm font-semibold ring-1 ring-inset ring-linea">Vale doble</span>}
                  <span className={p.pick ? "" : "text-sm text-suave"}>{p.pick ? `${p.pick.home}-${p.pick.away}` : "No pronosticó"}</span>
                  <span
                    className={`w-9 rounded py-0.5 text-center font-bold ${
                      (p.points ?? 0) >= 3 ? "bg-tinta text-panel" : p.points ? "bg-linea" : "font-normal text-suave"
                    }`}
                  >
                    {p.points === null ? "" : p.points === 0 ? "0" : `+${p.points}`}
                  </span>
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
