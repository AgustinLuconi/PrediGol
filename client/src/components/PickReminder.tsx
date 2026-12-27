import { getMe } from "../api/groups";
import { useToken } from "../hooks/storage";
import { useResource } from "../hooks/useResource";
import { href } from "../hooks/useRoute";
import { formatSoon } from "../utils/format";

/** Aviso en Inicio para quien juega con amigos y todavía no pronosticó lo que viene. Si algo falla, no molesta. */
export default function PickReminder() {
  const token = useToken();
  const { data } = useResource(token ? `yo:${token}` : null, () => getMe());
  const pending = data?.pending;
  if (!pending) return null;
  const { count, next, code } = pending;
  return (
    <section aria-label="Pronósticos pendientes" className="desplegar mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-lg bg-panel p-4 sm:px-6">
      <p className="min-w-0 flex-1 basis-64">
        <strong>
          Te {count === 1 ? "falta 1 pronóstico" : `faltan ${count} pronósticos`} en el Prode.
        </strong>{" "}
        <span className="text-suave">
          {next.home} - {next.away} cierra {formatSoon(next.date)}.
        </span>
      </p>
      <a
        href={href({ screen: "grupo", code })}
        className="inline-flex h-11 items-center rounded-md bg-tinta px-5 font-semibold text-panel transition-opacity hover:opacity-85"
      >
        Pronosticar
      </a>
    </section>
  );
}
