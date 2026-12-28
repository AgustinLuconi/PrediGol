import { FormEvent, useState } from "react";
import { createGroup, deleteMe, getMe } from "../api/groups";
import ErrorBanner from "../components/ErrorBanner";
import { FormError, TextField, primaryButton, secondaryButton } from "../components/Field";
import Flag from "../components/Flag";
import PersonalLink from "../components/PersonalLink";
import ProdeTabs from "../components/ProdeTabs";
import PushSettings from "../components/PushSettings";
import ScreenTitle from "../components/ScreenTitle";
import { TeamsSkeleton } from "../components/Skeletons";
import { setToken, useToken } from "../hooks/storage";
import { useResource } from "../hooks/useResource";
import { href, navigate } from "../hooks/useRoute";
import { LeagueConfig } from "../types";
import { disablePush } from "../utils/push";

export default function GroupsScreen({ leagues }: { leagues: LeagueConfig[] }) {
  const token = useToken();
  const { data, error, reload } = useResource(`yo:${token}`, async () => {
    if (token) return getMe();
    // Sin jugador todavía: solo se consulta si el Prode está activado.
    const health = await fetch("/api/health").then((r) => r.json());
    return health.groups ? null : ("inactivo" as const);
  });
  const [creating, setCreating] = useState(false);

  if (error?.status === 503 || data === "inactivo") {
    return (
      <>
        <ProdeTabs value="amigos" />
        <ScreenTitle detail="Falta conectar la base de datos. Mientras tanto, podés jugar solo: tus pronósticos se guardan en este navegador.">
          El Prode con amigos todavía no está activado
        </ScreenTitle>
      </>
    );
  }

  const groups = data?.groups ?? [];
  const known = data?.player;
  const showForm = creating || !token || (data !== null && groups.length === 0);

  return (
    <>
      <ProdeTabs value="amigos" />
      <ScreenTitle detail="Armá un grupo, mandá la invitación y pronostiquen el marcador de cada partido. El exacto vale 3 puntos; acertar solo quién gana o el empate, 1.">
        Prode con amigos
      </ScreenTitle>
      {error?.status === 401 && (
        <p className="mb-6 max-w-prose text-suave">
          El jugador guardado en este dispositivo ya no existe.{" "}
          <button onClick={() => setToken("")} className="font-semibold text-tinta underline underline-offset-4">
            Empezar de nuevo
          </button>
        </p>
      )}
      {error && error.status !== 401 && <ErrorBanner message={error.message} onRetry={reload} />}
      {token && !data && !error && <TeamsSkeleton />}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2 lg:items-start">
        {groups.length > 0 && (
          <section aria-label="Tus grupos">
            <h3 className="text-lg font-bold">Tus grupos</h3>
            <ul className="mt-2">
              {groups.map((g) => (
                <li key={g.code} className="border-b border-linea">
                  <a
                    href={href({ screen: "grupo", code: g.code })}
                    className="flex items-center gap-4 rounded-md py-3.5 transition-colors hover:bg-panel/70"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="ancha block text-xl leading-tight [overflow-wrap:anywhere]">{g.name}</span>
                      <span className="mt-1 block text-sm text-suave">
                        {g.members} {g.members === 1 ? "participante" : "participantes"}
                        {g.pending > 0 && <strong className="text-tinta">. Te {g.pending === 1 ? "falta 1 pronóstico" : `faltan ${g.pending} pronósticos`}</strong>}
                      </span>
                    </span>
                    <span className="flex flex-wrap justify-end gap-1.5">
                      {g.leagues.map((slug) => (
                        <Flag key={slug} slug={slug} />
                      ))}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            {!creating && (
              <button onClick={() => setCreating(true)} className={`mt-5 ${primaryButton}`}>
                Crear otro grupo
              </button>
            )}
          </section>
        )}
        {showForm && !error && (token === "" || data) && <CreateForm leagues={leagues} named={Boolean(known)} />}
        {!token && !error && <ReturningPlayer />}
        {known && !creating && (
          <div className="space-y-6">
            <PersonalLink name={known.name} />
            <PushSettings />
            <DeleteMe />
          </div>
        )}
      </div>
    </>
  );
}

function CreateForm({ leagues, named }: { leagues: LeagueConfig[]; named: boolean }) {
  const [name, setName] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (slug: string) => setChosen((c) => (c.includes(slug) ? c.filter((s) => s !== slug) : [...c, slug]));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (chosen.length === 0) return setError("Elegí al menos una competición");
    setBusy(true);
    setError("");
    try {
      const created = await createGroup({ name, leagues: chosen, playerName: named ? undefined : playerName });
      if (created.token) setToken(created.token);
      navigate({ screen: "grupo", code: created.code });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6" aria-label="Crear un grupo">
      <h3 className="text-lg font-bold">Crear un grupo</h3>
      <TextField label="Nombre del grupo" value={name} onChange={(e) => setName(e.target.value)} placeholder="Los pibes" minLength={3} maxLength={40} required />
      {!named && (
        <TextField label="Tu nombre" hint="Así te ven los demás en la tabla." value={playerName} onChange={(e) => setPlayerName(e.target.value)} minLength={2} maxLength={20} autoComplete="nickname" required />
      )}
      <fieldset>
        <legend className="font-semibold">Competiciones</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {leagues.map((l) => {
            const on = chosen.includes(l.slug);
            return (
              <button
                key={l.slug}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(l.slug)}
                className={`flex h-11 items-center gap-2.5 rounded-md px-3 text-[15px] font-medium transition-colors ${
                  on ? "bg-tinta text-panel" : "bg-panel ring-1 ring-inset ring-linea"
                }`}
              >
                <Flag slug={l.slug} />
                {l.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <FormError>{error}</FormError>
      <button disabled={busy} className={primaryButton}>
        {busy ? "Creando" : "Crear grupo"}
      </button>
    </form>
  );
}

/** Para seguir con el mismo jugador donde no se puede abrir el enlace, como en la app instalada del iPhone. */
function ReturningPlayer() {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const token = link.match(/#entrar-([\w-]{20,100})\s*$/)?.[1];
    if (token) navigate({ screen: "entrar", token });
    else setError("Ese no es un enlace personal. Copialo completo desde Tus grupos, en el dispositivo donde ya jugás.");
  };
  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg bg-panel p-4 sm:p-6" aria-label="Ya juego">
      <h3 className="text-lg font-bold">¿Ya jugás en otro dispositivo?</h3>
      <TextField label="Tu enlace personal" value={link} onChange={(e) => setLink(e.target.value)} autoComplete="off" required />
      <FormError>{error}</FormError>
      <button className={secondaryButton}>Entrar con mi enlace</button>
    </form>
  );
}

function DeleteMe() {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    try {
      await disablePush().catch(() => undefined);
      await deleteMe();
      setToken("");
    } catch (err) {
      setError((err as Error).message);
    }
  };
  if (!asking) {
    return (
      <button onClick={() => setAsking(true)} className="text-sm text-suave underline underline-offset-4 hover:text-tinta">
        Borrar mis datos del Prode
      </button>
    );
  }
  return (
    <div>
      <p className="max-w-prose">Se borran tu nombre y todos tus pronósticos, y salís de tus grupos. No se puede deshacer.</p>
      <FormError>{error}</FormError>
      <div className="mt-3 flex gap-2">
        <button onClick={remove} className={primaryButton}>
          Borrar mis datos
        </button>
        <button onClick={() => setAsking(false)} className="h-12 px-4 font-semibold">
          Cancelar
        </button>
      </div>
    </div>
  );
}
