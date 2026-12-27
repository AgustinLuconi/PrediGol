import { useState } from "react";
import { href } from "../hooks/useRoute";
import { Standings } from "../types";
import Segmented from "./Segmented";
import TeamBadge from "./TeamBadge";

type View = "posiciones" | "proyeccion";

const VIEWS: { value: View; label: string }[] = [
  { value: "posiciones", label: "Posiciones" },
  { value: "proyeccion", label: "Proyección" },
];

/** Una simulación nunca da certezas: los extremos se muestran como lo que son. */
const chance = (p: number) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : `${Math.round(p * 100)}%`);
/** Columnas que no entran en un teléfono. */
const WIDE = "hidden sm:table-cell";
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** Posiciones y proyección: juntas donde entran, alternadas en el teléfono. */
export default function StandingsTable({ data, league }: { data: Standings; league: string }) {
  const [view, setView] = useState<View>("posiciones");
  const { zones, rows, remaining, note } = data;
  const projected = remaining > 0 && rows.every((r) => r.chances);
  const now = !projected || view === "posiciones" ? "" : "hidden lg:table-cell";
  const later = view === "proyeccion" ? "" : "hidden lg:table-cell";
  const adjusted = rows.filter((r) => r.adjustment !== 0);
  const cell = "px-1.5 text-right sm:px-3";

  return (
    <section aria-label="Tabla de posiciones">
      {projected ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
          <p className="max-w-prose text-[15px] text-suave">
            La proyección juega 5.000 veces los {remaining} partidos que faltan, según el modelo.
          </p>
          <div className="lg:hidden">
            <Segmented variant="filtro" label="Qué ver" options={VIEWS} value={view} onChange={setView} />
          </div>
        </div>
      ) : (
        remaining === 0 && <p className="mb-3 text-[15px] text-suave">La temporada terminó.</p>
      )}
      <table className="cifras w-full overflow-hidden rounded-lg bg-panel">
        <thead>
          <tr className="border-b border-linea text-sm text-suave [&>th]:h-11 [&>th]:font-medium">
            <th scope="col" className="w-9 pl-3 text-left sm:w-12 sm:pl-4"><span className="sr-only">Puesto</span></th>
            <th scope="col" className="text-left">Equipo</th>
            <th scope="col" className={`${cell} ${now}`}><abbr title="Partidos jugados" className="no-underline">PJ</abbr></th>
            <th scope="col" className={`${cell} ${now || WIDE}`}><abbr title="Ganados, empatados y perdidos" className="no-underline">G-E-P</abbr></th>
            <th scope="col" className={`${cell} ${now}`}><abbr title="Diferencia de gol" className="no-underline">Dif.</abbr></th>
            <th scope="col" className={`${cell} pr-3 sm:pr-4 ${now}`}><abbr title="Puntos" className="no-underline">Pts</abbr></th>
            {projected && (
              <>
                <th scope="col" className={`${cell} ${later || WIDE}`}>Pts al final</th>
                {zones.map((z) => (
                  <th key={z.short} scope="col" className={`${cell} ${later}`}>
                    <abbr title={z.label} className="no-underline">{z.short}</abbr>
                  </th>
                ))}
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.team.id} className="border-b border-linea last:border-0">
              <td className="pl-3 text-suave sm:pl-4">{r.position}</td>
              <td className="py-1.5">
                <a
                  href={href({ screen: "equipo", league, team: r.team.id })}
                  className="flex min-h-11 items-center gap-2.5 font-semibold leading-snug underline-offset-4 hover:underline"
                >
                  <span className="hidden shrink-0 sm:block">
                    <TeamBadge team={r.team} size={28} />
                  </span>
                  <span className="[overflow-wrap:anywhere]">
                    {r.team.name}
                    {r.adjustment !== 0 && <span className="font-normal text-suave"> *</span>}
                  </span>
                </a>
              </td>
              <td className={`${cell} ${now}`}>{r.played}</td>
              <td className={`${cell} whitespace-nowrap ${now || WIDE}`}>
                {r.won}-{r.drawn}-{r.lost}
              </td>
              <td className={`${cell} ${now}`}>{signed(r.scored - r.conceded)}</td>
              <td className={`${cell} ancha pr-3 text-lg sm:pr-4 ${now}`}>{r.points}</td>
              {projected && (
                <>
                  <td className={`${cell} ${later || WIDE}`}>{Math.round(r.expectedPoints!)}</td>
                  {r.chances!.map((p, i) => (
                    <td key={zones[i].short} className={`p-0.5 ${later}`}>
                      <span
                        className={`flex h-11 items-center justify-end rounded px-1.5 sm:px-3 ${p < 0.01 ? "text-suave" : "font-semibold"}`}
                        style={{ backgroundColor: `rgb(var(--tinta) / ${(p * 0.22).toFixed(3)})` }}
                      >
                        {chance(p)}
                      </span>
                    </td>
                  ))}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="max-w-prose space-y-1.5 pt-3 text-sm text-suave">
        {adjusted.map((r) => (
          <p key={r.team.id}>
            * {r.team.name}: {Math.abs(r.adjustment)} {Math.abs(r.adjustment) === 1 ? "punto" : "puntos"} {r.adjustment < 0 ? "menos" : "más"} por
            decisión de la liga.
          </p>
        ))}
        {projected && note && <p>{note}</p>}
        {projected && <p>Son estimaciones: no tienen en cuenta fichajes, lesiones ni partidos de otras competiciones.</p>}
      </div>
    </section>
  );
}
