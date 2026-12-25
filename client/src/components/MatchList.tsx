import { Fragment, ReactNode, useMemo, useRef, useState } from "react";
import { MatchPrediction } from "../types";
import { formatDay, formatPercent, formatShortDay, formatTime } from "../utils/format";
import { useFlip } from "../hooks/useFlip";
import Segmented from "./Segmented";

type Order = "fecha" | "favorito" | "goles";

const ORDERS: { value: Order; label: string }[] = [
  { value: "fecha", label: "Por fecha" },
  { value: "favorito", label: "Más definidos" },
  { value: "goles", label: "Más goles" },
];

export const topProbability = ({ prediction: { probabilities: p } }: MatchPrediction) =>
  Math.max(p.homeWin, p.draw, p.awayWin);
export const totalGoals = ({ prediction: p }: MatchPrediction) => p.homeExpectedGoals + p.awayExpectedGoals;

interface Props {
  matches: MatchPrediction[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  /** En pantallas chicas, el análisis se abre debajo del partido elegido. */
  renderInline?: (match: MatchPrediction) => ReactNode;
}

export function OutcomeHeaders() {
  return (
    <div className="flex justify-end text-[13px] text-suave sm:text-sm" aria-hidden>
      {["Local", "Empate", "Visita"].map((h) => (
        <span key={h} className="w-12 text-center sm:w-[3.4rem]">{h}</span>
      ))}
    </div>
  );
}

export default function MatchList({ matches, selectedId, onSelect, renderInline }: Props) {
  const [order, setOrder] = useState<Order>("fecha");
  const list = useRef<HTMLUListElement>(null);
  useFlip(list, order);

  const sorted = useMemo(() => {
    const copy = [...matches];
    if (order === "favorito") copy.sort((a, b) => topProbability(b) - topProbability(a));
    else if (order === "goles") copy.sort((a, b) => totalGoals(b) - totalGoals(a));
    else copy.sort((a, b) => a.fixture.date.localeCompare(b.fixture.date));
    return copy;
  }, [matches, order]);

  return (
    <section aria-label="Próximos partidos">
      <div className="sin-barra overflow-x-auto">
        <Segmented variant="filtro" label="Ordenar partidos" options={ORDERS} value={order} onChange={setOrder} />
      </div>
      <div className="pt-3">
        <OutcomeHeaders />
      </div>
      <ul ref={list}>
        {sorted.map((match, idx) => {
          const { fixture } = match;
          const day = formatDay(fixture.date);
          const newDay = order === "fecha" && (idx === 0 || formatDay(sorted[idx - 1].fixture.date) !== day);
          const open = fixture.id === selectedId;
          return (
            <Fragment key={fixture.id}>
              {newDay && (
                <li className={`pb-1 text-sm font-semibold ${idx === 0 ? "-mt-5" : "mt-5"}`}>{day}</li>
              )}
              <li data-flip={fixture.id} data-match={fixture.id} className="scroll-mt-16 border-b border-linea">
                <MatchRow match={match} open={open} showDay={order !== "fecha"} onSelect={() => onSelect(fixture.id)} />
                {open && renderInline && <div className="desplegar pb-6">{renderInline(match)}</div>}
              </li>
            </Fragment>
          );
        })}
      </ul>
    </section>
  );
}

interface RowProps {
  match: MatchPrediction;
  /** Sin definir cuando la fila lleva a otra pantalla en vez de abrir el análisis. */
  open?: boolean;
  showDay?: boolean;
  onSelect: () => void;
}

export function MatchRow({ match: { fixture, prediction }, open, showDay, onSelect }: RowProps) {
  const { homeWin, draw, awayWin } = prediction.probabilities;
  const best = Math.max(homeWin, draw, awayWin);
  const cells = [
    { label: "Local", value: homeWin, style: "bg-local text-white" },
    { label: "Empate", value: draw, style: "bg-empate text-white" },
    { label: "Visita", value: awayWin, style: "bg-visita text-white" },
  ];
  return (
    <button
      onClick={onSelect}
      aria-expanded={open}
      className={`flex w-full items-center gap-2 rounded-md py-2.5 sm:gap-3 text-left transition-colors ${
        open ? "bg-panel" : "hover:bg-panel/70"
      }`}
    >
      <span className="cifras w-12 sm:w-[3.4rem] shrink-0 pl-2 text-sm leading-6 text-suave">
        {showDay && <span className="block">{formatShortDay(fixture.date)}</span>}
        {fixture.timeTbd ? <abbr title="Hora a confirmar" className="no-underline">--:--</abbr> : formatTime(fixture.date)}
      </span>
      <span className="min-w-0 flex-1 leading-6">
        <span className={`block truncate ${homeWin === best ? "font-bold" : ""}`}>{fixture.homeTeam.name}</span>
        <span className={`block truncate ${awayWin === best ? "font-bold" : ""}`}>{fixture.awayTeam.name}</span>
      </span>
      <span className="cifras flex shrink-0">
        {cells.map((c) => (
          <span key={c.label} className="w-12 sm:w-[3.4rem] px-0.5">
            <span className="sr-only">{c.label}: </span>
            <span
              className={`flex h-10 items-center justify-center rounded text-[15px] font-semibold ${
                c.value === best ? c.style : "text-suave"
              }`}
            >
              {formatPercent(c.value)}
            </span>
          </span>
        ))}
      </span>
    </button>
  );
}
