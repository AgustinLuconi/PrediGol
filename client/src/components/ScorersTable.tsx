import { useRef, useState } from "react";
import { useFlip } from "../hooks/useFlip";
import { href } from "../hooks/useRoute";
import { Scorer } from "../types";
import { formatDecimal } from "../utils/format";
import Segmented from "./Segmented";
import TeamBadge from "./TeamBadge";

type Metric = "goals" | "xg" | "assists";

const METRICS: { value: Metric; label: string }[] = [
  { value: "goals", label: "Goles" },
  { value: "xg", label: "Ocasiones" },
  { value: "assists", label: "Asistencias" },
];

const SHOWN = 30;

export default function ScorersTable({ players, league }: { players: Scorer[]; league: string }) {
  const [metric, setMetric] = useState<Metric>("goals");
  const body = useRef<HTMLTableSectionElement>(null);
  // Ya vienen por goles: el orden es estable, así que a igualdad mandan los goles.
  const rows = [...players].sort((a, b) => b[metric] - a[metric]).slice(0, SHOWN);
  useFlip(body, metric);

  const cell = "px-1.5 text-right sm:px-4";
  const head = (id: Metric, label: string, title?: string) => (
    <th scope="col" className={`${cell} ${id === metric ? "font-bold text-tinta" : "font-medium"}`}>
      {title ? <abbr title={title} className="no-underline">{label}</abbr> : label}
    </th>
  );
  const value = (id: Metric, text: string | number) => (
    <td className={`${cell} ${id === metric ? "ancha text-lg" : ""}`}>{text}</td>
  );

  return (
    <section aria-label="Goleadores" className="max-w-4xl">
      <div className="mb-3">
        <Segmented variant="filtro" label="Ordenar por" options={METRICS} value={metric} onChange={setMetric} />
      </div>
      <table className="cifras w-full overflow-hidden rounded-lg bg-panel">
        <thead>
          <tr className="h-11 border-b border-linea text-sm text-suave">
            <th scope="col" className="w-9 pl-3 text-left sm:w-14 sm:pl-4"><span className="sr-only">Puesto</span></th>
            <th scope="col" className="text-left font-medium">Jugador</th>
            {head("goals", "Goles")}
            {head("xg", "Ocas.", "Goles que valían sus ocasiones")}
            {head("assists", "Asist.", "Asistencias")}
            <th scope="col" className={`${cell} hidden font-medium sm:table-cell`}>Minutos por gol</th>
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map((p) => (
            <tr key={p.id} data-flip={p.id} className="border-b border-linea last:border-0">
              {/* Los empatados comparten puesto. */}
              <td className="pl-3 text-suave sm:pl-4">{rows.findIndex((r) => r[metric] === p[metric]) + 1}</td>
              <td className="py-2">
                <span className="flex items-center gap-3">
                  <span className="hidden shrink-0 sm:block">
                    <TeamBadge team={p.team} size={28} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{p.name}</span>
                    <a
                      href={href({ screen: "equipo", league, team: p.team.id })}
                      className="block text-sm leading-snug text-suave underline-offset-4 hover:text-tinta hover:underline"
                    >
                      {p.team.name}
                    </a>
                  </span>
                </span>
              </td>
              {value("goals", p.goals)}
              {value("xg", formatDecimal(p.xg, 1))}
              {value("assists", p.assists)}
              <td className={`${cell} hidden sm:table-cell`}>{p.goals > 0 ? Math.round(p.minutes / p.goals) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="max-w-prose pt-3 text-sm text-suave">
        Ocasiones: cuántos goles se esperaban por la calidad de sus remates. Quien hizo muchos más suele bajar el ritmo.
        Las asistencias siguen el criterio del juego oficial de la Premier, que puede contar más que otras tablas.
      </p>
    </section>
  );
}
