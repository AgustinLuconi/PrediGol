import { useEffect, useState } from "react";
import { useToken } from "../hooks/storage";
import { PushState, disablePush, enablePush, pushState } from "../utils/push";
import { FormError, primaryButton, secondaryButton } from "./Field";

/**
 * Activa los avisos de pronósticos pendientes. Con `offer` se muestra solo
 * mientras se puedan activar, para invitar sin repetir lo que ya está resuelto.
 */
export default function PushSettings({ offer = false }: { offer?: boolean }) {
  const token = useToken();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let current = true;
    pushState().then(
      (s) => current && setState(s),
      () => current && setState("imposible")
    );
    return () => {
      current = false;
    };
  }, [token]);

  if (!state) return null;
  if (offer && state !== "apagados" && !note) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await action();
    } catch (err) {
      console.warn(err);
      setError("No se pudieron cambiar los avisos. Revisá la conexión y probá de nuevo.");
    }
    setBusy(false);
  };
  const enable = () =>
    run(async () => {
      const { state: next, delivered } = await enablePush();
      setState(next);
      if (next === "activos") setNote(delivered ? "Listo. Te mandamos uno de prueba." : "Quedaron activados, pero el de prueba no salió. Si no te llegan, desactivalos y volvé a activarlos.");
    });
  const disable = () =>
    run(async () => {
      await disablePush();
      setState("apagados");
    });

  return (
    <section aria-label="Avisos" className="rounded-lg bg-panel p-4 sm:p-6">
      <h3 className="text-lg font-bold">Avisos en este dispositivo</h3>
      <div className="mt-1.5 max-w-prose text-suave">
        {state === "instalar" ? (
          <>
            <p>En iPhone y iPad funcionan solo con PrediGol en la pantalla de inicio:</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Copiá tu enlace personal, que está en Tus grupos.</li>
              <li>En Safari, tocá Compartir y después Agregar a inicio.</li>
              <li>Abrí PrediGol desde ahí, entrá en Prode, Con amigos, y pegá tu enlace.</li>
              <li>Activá los avisos en esa misma pantalla.</li>
            </ol>
          </>
        ) : state === "bloqueados" ? (
          <p>Están bloqueados para PrediGol. Permití las notificaciones en la configuración del navegador y volvé a esta pantalla.</p>
        ) : state === "imposible" ? (
          <p>Este navegador no los permite. Probá con Chrome, Edge o Firefox.</p>
        ) : (
          <p>
            {state === "activos" ? "Están activados. Te avisamos" : "Te avisamos"} antes de los partidos que te falte
            pronosticar, como mucho dos veces por día y nunca de madrugada.
          </p>
        )}
      </div>
      <p role="status" className={note ? "mt-3 font-semibold" : ""}>{note}</p>
      <FormError>{error}</FormError>
      {state === "apagados" && (
        <button onClick={enable} disabled={busy} className={`mt-4 ${primaryButton}`}>
          {busy ? "Activando" : "Activar avisos"}
        </button>
      )}
      {state === "activos" && !offer && (
        <button onClick={disable} disabled={busy} className={`mt-4 ${secondaryButton}`}>
          Desactivar avisos
        </button>
      )}
    </section>
  );
}
