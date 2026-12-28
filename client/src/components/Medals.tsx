import { ReactNode, useState } from "react";
import { MedalId, Profile, StandingRow } from "../api/groups";

const MEDALS: { id: MedalId; name: string; how: string; icon: ReactNode }[] = [
  { id: "fecha", name: "Fecha ganada", how: "Sumar más que nadie en una fecha", icon: <path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8.5 20h7" /> },
  { id: "exactos", name: "Triplete", how: "Tres marcadores exactos en una fecha", icon: <path d="M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M17 4v3h3" /> },
  { id: "racha", name: "En racha", how: "Cinco aciertos seguidos", icon: <path d="M12 21c-4 0-6.5-2.7-6.5-6.2C5.5 10.5 10 9 10.5 3c4 2 8 6.5 8 11.5 0 3.8-2.5 6.5-6.5 6.5zM12 21c-1.7 0-2.8-1.2-2.8-2.8 0-1.9 1.7-2.7 2.8-4.7 1.2 2 2.8 2.8 2.8 4.7 0 1.6-1.1 2.8-2.8 2.8z" /> },
  { id: "modelo", name: "Más que el modelo", how: "Sumar más que el modelo en una fecha", icon: <path d="M5 8h14v10H5zM12 8V4M9 12.5v1M15 12.5v1M2.5 12v3M21.5 12v3" /> },
  { id: "completa", name: "Asistencia perfecta", how: "Pronosticar todos los partidos de una fecha", icon: <path d="M5 5h14v15H5zM9 3v4M15 3v4M8.5 13l2.5 2.5 4.5-4.5" /> },
  { id: "unico", name: "Solo vos", how: "Ser la única persona que acierta un marcador", icon: <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" /> },
  { id: "comodin", name: "Comodín perfecto", how: "Marcador exacto en el partido del comodín", icon: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.8l-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8z" /> },
];

/** Las medallas de cada participante: las ganadas primero, y cómo conseguir las que faltan. */
export default function Medals({ profiles, standings, me, withJoker }: { profiles: Profile[]; standings: StandingRow[]; me: number; withJoker: boolean }) {
  const [chosen, setChosen] = useState(me);
  const profile = profiles.find((p) => p.id === chosen) ?? profiles.find((p) => p.id === me);
  if (!profile) return null;
  // Las que no se pueden ganar en este grupo no se ofrecen como pendientes.
  const possible = MEDALS.filter(
    ({ id }) =>
      profile.medals[id] > 0 ||
      ((id !== "unico" || profiles.length > 2) && (id !== "fecha" || profiles.length > 1) && (id !== "comodin" || withJoker))
  );
  const sorted = [...possible].sort((a, b) => Number(profile.medals[b.id] > 0) - Number(profile.medals[a.id] > 0));

  return (
    <section aria-label="Medallas" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h3 className="text-xl font-bold">Medallas</h3>
        {profiles.length > 1 && (
          <label className="flex min-w-0 max-w-full items-center gap-2 text-suave">
            De
            <select
              value={profile.id}
              onChange={(e) => setChosen(Number(e.target.value))}
              className="h-11 min-w-0 max-w-[12rem] rounded-md bg-panel px-3 font-semibold text-tinta ring-1 ring-inset ring-linea"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === me ? "Vos" : standings.find((r) => r.id === p.id)?.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {profile.best > 1 && <p className="cifras mt-2 text-suave">Mejor racha: {profile.best} aciertos seguidos.</p>}
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-8 rounded-lg bg-panel px-4 sm:grid-cols-2">
        {sorted.map(({ id, name, how, icon }) => {
          const times = profile.medals[id];
          return (
            <li key={id} className="flex items-center gap-3 border-b border-linea py-3 last:border-0">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${times > 0 ? "bg-tinta text-panel" : "text-suave ring-1 ring-inset ring-linea"}`}>
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {icon}
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-semibold leading-snug ${times > 0 ? "" : "text-suave"}`}>{id === "unico" && profile.id !== me ? "Nadie más" : name}</span>
                <span className="block text-sm leading-snug text-suave">{how}</span>
              </span>
              <span className="cifras shrink-0 text-right">{times > 0 ? <strong>x{times}</strong> : <span className="text-sm text-suave">Falta</span>}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
