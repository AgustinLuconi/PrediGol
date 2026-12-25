import { CSSProperties, useEffect, useMemo, useState } from "react";
import { PredictionResult } from "../types";
import { formatDecimal } from "../utils/format";
import { Outcome, buildScoreMatrix, outcomeOf } from "../utils/scoreMatrix";

const COLOR: Record<Outcome, string> = {
  local: "var(--local)",
  empate: "var(--empate)",
  visita: "var(--visita)",
};

function percent(p: number): string {
  return p > 0 && p < 0.01 ? "<1" : String(Math.round(p * 100));
}

interface Props {
  prediction: Pick<
    PredictionResult,
    "homeTeam" | "awayTeam" | "homeExpectedGoals" | "awayExpectedGoals" | "mostLikelyScore"
  >;
  highlight: Outcome | null;
}

/**
 * Todos los marcadores posibles según el modelo. Filas = goles del local,
 * columnas = goles del visitante; la diagonal son los empates.
 */
export default function ScoreMatrix({ prediction, highlight }: Props) {
  const { homeExpectedGoals, awayExpectedGoals, mostLikelyScore: top } = prediction;
  const matrix = useMemo(
    () => buildScoreMatrix(homeExpectedGoals, awayExpectedGoals),
    [homeExpectedGoals, awayExpectedGoals]
  );
  const [picked, setPicked] = useState<[number, number] | null>(null);
  useEffect(() => setPicked(null), [prediction]);

  // Con mucho gol esperado hace falta una grilla más grande para no dejar marcadores afuera.
  const size = Math.max(homeExpectedGoals, awayExpectedGoals) > 3 ? 9 : 6;
  const goals = Array.from({ length: size }, (_, i) => i);
  const max = Math.max(...matrix.flat());
  const shown = goals.reduce((sum, h) => sum + goals.reduce((s, a) => s + matrix[h][a], 0), 0);
  const [h, a] = picked ?? [top.home, top.away];

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-lg font-bold">Marcadores posibles</h3>
        <p className="cifras text-[15px]" aria-live="polite">
          <span className="text-suave">{picked ? "Probabilidad de" : "Más probable:"}</span>{" "}
          <strong>
            {h}-{a}
          </strong>
          , {formatDecimal(matrix[h][a] * 100, 1)}%
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        <span className="flex w-5 shrink-0 items-center justify-center" aria-hidden>
          <span className="max-w-[16rem] rotate-180 truncate text-sm font-medium text-local-texto [writing-mode:vertical-rl]">
            Goles {prediction.homeTeam}
          </span>
        </span>
        <div className="min-w-0 flex-1" onMouseLeave={() => setPicked(null)}>
          <p className="truncate pb-1 pl-6 text-center text-sm font-medium text-visita-texto" aria-hidden>
            Goles {prediction.awayTeam}
          </p>
          <div
            className="cifras grid gap-[3px]"
            style={{ gridTemplateColumns: `1.25rem repeat(${size}, minmax(0, 1fr))` }}
          >
            <span />
            {goals.map((g) => (
              <span key={g} className="text-center text-sm text-suave" aria-hidden>
                {g}
              </span>
            ))}
            {goals.map((home) => (
              <Row key={home} label={home}>
                {goals.map((away) => {
                  const p = matrix[home][away];
                  const outcome = outcomeOf(home, away);
                  const intensity = Math.round((p / max) * 100);
                  const isTop = home === top.home && away === top.away;
                  const isPicked = picked?.[0] === home && picked[1] === away;
                  return (
                    <button
                      key={away}
                      onMouseEnter={() => setPicked([home, away])}
                      onFocus={() => setPicked([home, away])}
                      onClick={() => setPicked([home, away])}
                      aria-label={`${home} a ${away}: ${percent(p)} por ciento`}
                      className={`celda flex h-10 items-center justify-center rounded-[3px] text-sm ${
                        intensity > 76 ? "text-white" : "text-tinta"
                      } ${isTop ? "font-extrabold" : ""} ${
                        isPicked || (isTop && !picked) ? "ring-2 ring-tinta ring-offset-1 ring-offset-panel" : ""
                      } ${highlight && highlight !== outcome ? "opacity-20" : ""}`}
                      style={
                        {
                          "--c": COLOR[outcome],
                          "--i": intensity,
                          "--d": `${(Math.abs(home - top.home) + Math.abs(away - top.away)) * 45}ms`,
                        } as CSSProperties
                      }
                    >
                      {percent(p)}
                    </button>
                  );
                })}
              </Row>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-3 text-sm text-suave">
        En porcentaje. {shown < 0.995 && `Los marcadores más abultados suman ${formatDecimal((1 - shown) * 100, 1)}%.`}
      </p>
    </div>
  );
}

function Row({ label, children }: { label: number; children: React.ReactNode }) {
  return (
    <>
      <span className="flex items-center justify-center text-sm text-suave" aria-hidden>
        {label}
      </span>
      {children}
    </>
  );
}
