import { useEffect, useMemo, useRef, useState } from "react";
import { PredictionResult } from "../types";
import { prefersReducedMotion } from "../hooks/useMediaQuery";
import { Outcome, buildScoreMatrix, drawScore, outcomeOf } from "../utils/scoreMatrix";

const DURATION_MS = 4500;

interface Goal {
  minute: number;
  side: "local" | "visita";
}

/** Reparte los goles en minutos distintos y al azar. */
function schedule(home: number, away: number): Goal[] {
  const minutes = new Set<number>();
  while (minutes.size < home + away) minutes.add(1 + Math.floor(Math.random() * 90));
  return [...minutes]
    .map((minute, i): Goal => ({ minute, side: i < home ? "local" : "visita" }))
    .sort((a, b) => a.minute - b.minute);
}

function scorers(goals: Goal[], side: Goal["side"], team: string): string[] {
  const own = goals.filter((g) => g.side === side);
  return own.length ? [`${team} ${own.map((g) => `${g.minute}'`).join(", ")}`] : [];
}

/** Juega el partido: sortea un marcador con las probabilidades del modelo y lo relata en segundos. */
export default function PlayMatch({ prediction }: { prediction: PredictionResult }) {
  const { homeTeam, awayTeam, homeExpectedGoals, awayExpectedGoals } = prediction;
  const matrix = useMemo(() => buildScoreMatrix(homeExpectedGoals, awayExpectedGoals), [homeExpectedGoals, awayExpectedGoals]);
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [minute, setMinute] = useState(0);
  const [tally, setTally] = useState<Record<Outcome, number>>({ local: 0, empate: 0, visita: 0 });
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const playing = goals !== null && minute < 90;
  const seen = (goals ?? []).filter((g) => g.minute <= minute);
  const count = (side: Goal["side"]) => seen.filter((g) => g.side === side).length;
  const played = tally.local + tally.empate + tally.visita;

  const play = () => {
    const [h, a] = drawScore(matrix);
    setGoals(schedule(h, a));
    const finish = () => {
      setMinute(90);
      setTally((t) => ({ ...t, [outcomeOf(h, a)]: t[outcomeOf(h, a)] + 1 }));
    };
    if (prefersReducedMotion()) return finish();
    setMinute(0);
    const start = performance.now();
    const step = (now: number) => {
      const m = Math.floor((Math.max(0, now - start) / DURATION_MS) * 90);
      if (m >= 90) return finish();
      setMinute(m);
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  return (
    <section aria-label="Jugar el partido" className="rounded-lg bg-panel p-4 sm:p-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
        <span className="font-semibold leading-tight">{homeTeam}</span>
        <span className="ancha cifras flex items-center gap-2 text-5xl leading-none" aria-live={playing ? "off" : "polite"}>
          <Digit value={goals ? count("local") : null} />
          <span className="text-2xl text-suave">-</span>
          <Digit value={goals ? count("visita") : null} />
        </span>
        <span className="text-right font-semibold leading-tight">{awayTeam}</span>
      </div>

      <div className="relative mt-6 h-2 bg-fondo" aria-hidden>
        <div className="h-full bg-tinta" style={{ width: `${(minute / 90) * 100}%` }} />
        {seen.map((g, i) => (
          <span
            key={i}
            className={`gol absolute -top-1 h-4 w-4 -translate-x-1/2 rounded-full ring-2 ring-panel ${g.side === "local" ? "bg-local" : "bg-visita"}`}
            style={{ left: `${(g.minute / 90) * 100}%` }}
          />
        ))}
      </div>
      <p className="cifras mt-3 min-h-12 text-[15px] text-suave">
        {goals === null && "Cada marcador puede salir según su probabilidad en la matriz."}
        {playing && `Minuto ${minute}`}
        {goals !== null && !playing && (
          <>
            Final.{" "}
            {goals.length === 0
              ? "Sin goles."
              : `${[...scorers(goals, "local", homeTeam), ...scorers(goals, "visita", awayTeam)].join(". ")}.`}
          </>
        )}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          onClick={play}
          disabled={playing}
          className="h-12 rounded-md bg-tinta px-6 font-semibold text-panel transition-opacity hover:opacity-85 disabled:opacity-50"
        >
          {played ? "Jugar de nuevo" : "Jugar el partido"}
        </button>
        {played > 0 && (
          <p className="cifras text-[15px] text-suave">
            {played === 1 ? "1 jugado" : `${played} jugados`}: {tally.local} local, {tally.empate} {tally.empate === 1 ? "empate" : "empates"}, {tally.visita} visita
          </p>
        )}
      </div>
    </section>
  );
}

/** La clave cambia con el valor para que el número entre rebotando en cada gol. */
function Digit({ value }: { value: number | null }) {
  return (
    <span key={value ?? "-"} className={`inline-block min-w-[2.2rem] text-center ${value ? "gol" : ""}`}>
      {value ?? 0}
    </span>
  );
}
