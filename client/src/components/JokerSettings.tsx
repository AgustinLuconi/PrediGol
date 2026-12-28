import { useState } from "react";
import { GroupDetail, setJoker } from "../api/groups";
import { formatDay } from "../utils/format";
import { FormError, secondaryButton } from "./Field";

/** Explica el comodín del grupo; quien lo administra puede prenderlo o apagarlo. */
export default function JokerSettings({ group, isOwner, onChanged }: { group: GroupDetail["group"]; isOwner: boolean; onChanged: () => Promise<unknown> | void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { from, until } = group.joker;
  const future = (date: string | null) => date !== null && Date.parse(date) > Date.now();
  const on = from !== null && (until === null || future(until));
  if (!on && !isOwner) return null;

  const change = async (next: boolean) => {
    setBusy(true);
    setError("");
    try {
      await setJoker(group.code, next);
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  const day = (date: string) => formatDay(date).toLowerCase().replace(",", "");

  return (
    <section aria-label="Comodín" className="mt-8 rounded-lg bg-panel p-4 sm:p-6">
      <h3 className="text-lg font-bold">Comodín</h3>
      <p className="mt-1.5 max-w-prose text-suave">
        Cada uno elige un partido por fecha que le vale doble.{" "}
        {!on
          ? "Está apagado. Si lo activás, empieza en la próxima fecha y no cambia los puntos ya ganados."
          : until
            ? `Se juega hasta la fecha en curso: desde el ${day(until)} ya no se puede elegir.`
            : future(from)
              ? `Empieza el ${day(from)}. Ya se puede elegir en Pronosticar para los partidos desde ese día.`
              : "Está activado: se elige en Pronosticar, hasta que empieza el partido."}{" "}
        {on && "El modelo juega sin comodín."}
      </p>
      <FormError>{error}</FormError>
      {isOwner && (
        <button onClick={() => change(!on || until !== null)} disabled={busy} className={`mt-4 ${secondaryButton}`}>
          {!on ? "Activar comodín" : until ? "Seguir con comodín" : "Apagar comodín"}
        </button>
      )}
    </section>
  );
}
