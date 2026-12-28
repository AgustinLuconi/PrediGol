import { PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { ParticipantId, Round, StandingRow } from "../api/groups";
import { formatShortDay } from "../utils/format";
import { points } from "./RoundPicker";

const HEIGHT = 220;
const PAD = { top: 14, right: 12, bottom: 28, left: 34 };

/** Puntos acumulados fecha a fecha: tu línea contra la de quien elijas, y el resto de fondo. */
export default function Evolution({ rounds, me, standings }: { rounds: Round[]; me: number; standings: StandingRow[] }) {
  const others = standings.filter((r) => r.id !== me);
  const [rivalId, setRivalId] = useState<ParticipantId | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const enough = rounds.length > 1;

  useLayoutEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [enough]);

  if (!enough || others.length === 0) return null;

  const rival = others.find((r) => r.id === rivalId) ?? others[0];
  const ordered = [...rounds].reverse();
  const totals = new Map(
    standings.map(({ id }) => {
      let total = 0;
      return [id, [0, ...ordered.map((round) => (total += round.rows.find((r) => r.id === id)?.points ?? 0))]];
    })
  );
  const last = ordered.length;
  const at = Math.min(picked ?? last, last);
  const top = Math.max(4, ...[...totals.values()].map((v) => v[last]));
  const step = niceStep(top / 3);
  const x = (i: number) => PAD.left + (i / last) * Math.max(0, width - PAD.left - PAD.right);
  const y = (v: number) => HEIGHT - PAD.bottom - (v / top) * (HEIGHT - PAD.top - PAD.bottom);
  const path = (id: ParticipantId) => totals.get(id)!.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const mine = totals.get(me)!;
  const theirs = totals.get(rival.id)!;
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const position = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    const i = Math.round((position / (width - PAD.left - PAD.right)) * last);
    setPicked(Math.min(last, Math.max(1, i)));
  };

  return (
    <section aria-label="Evolución" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h3 className="text-xl font-bold">Evolución</h3>
        <label className="flex min-w-0 max-w-full items-center gap-2 text-suave">
          Comparar con
          <select
            value={String(rival.id)}
            onChange={(e) => setRivalId(others.find((r) => String(r.id) === e.target.value)!.id)}
            className="h-11 min-w-0 max-w-[12rem] rounded-md bg-panel px-3 font-semibold text-tinta ring-1 ring-inset ring-linea"
          >
            {others.map((r) => (
              <option key={r.id} value={String(r.id)}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="cifras mt-3 rounded-lg bg-panel p-4">
        <p className="text-sm text-suave">{at === last && !ordered[last - 1].closed ? "Total hasta ahora" : `Total hasta el ${formatShortDay(ordered[at - 1].to)}`}</p>
        <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
          <Key label="Vos" value={mine[at]} />
          <Key label={rival.name} value={theirs[at]} dashed />
        </ul>
        <div ref={box} className="mt-2">
          <svg
            width={width}
            height={HEIGHT}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}
            className="block touch-pan-y"
            role="img"
            aria-label={`Puntos acumulados en ${last} fechas: vos ${points(mine[last])}, ${rival.name} ${points(theirs[last])}. El detalle está en Por fecha.`}
          >
            {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-linea" />
                <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="fill-suave text-xs">
                  {v}
                </text>
              </g>
            ))}
            <text x={x(1)} y={HEIGHT - 6} textAnchor={last > 2 ? "start" : "middle"} className="fill-suave text-xs">
              {formatShortDay(ordered[0].to)}
            </text>
            <text x={x(last)} y={HEIGHT - 6} textAnchor="end" className="fill-suave text-xs">
              {formatShortDay(ordered[last - 1].to)}
            </text>
            {others
              .filter((r) => r.id !== rival.id)
              .map((r) => (
                <path key={r.id} d={path(r.id)} fill="none" strokeWidth="1.5" strokeLinejoin="round" className="stroke-suave opacity-35" />
              ))}
            <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-suave opacity-50" />
            <path d={path(rival.id)} fill="none" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" className="stroke-tinta" />
            <path d={path(me)} fill="none" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" className="stroke-tinta" />
            <circle cx={x(at)} cy={y(theirs[at])} r="4.5" strokeWidth="2" className="fill-panel stroke-tinta" />
            <circle cx={x(at)} cy={y(mine[at])} r="5" strokeWidth="2" className="fill-tinta stroke-panel" />
          </svg>
        </div>
      </div>
    </section>
  );
}

function Key({ label, value, dashed }: { label: string; value: number; dashed?: boolean }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <svg width="22" height="6" aria-hidden className="shrink-0">
        <line x1="0" x2="22" y1="3" y2="3" strokeWidth={dashed ? 2 : 3} strokeDasharray={dashed ? "5 4" : undefined} className="stroke-tinta" />
      </svg>
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      <strong>{value}</strong>
    </li>
  );
}

/** 1, 2, 5, 10, 20, 50... */
function niceStep(rough: number): number {
  const base = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
  return base * ([1, 2, 5, 10].find((m) => m * base >= rough) ?? 10);
}
