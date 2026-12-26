import { Results } from "../api/client";
import { MatchEvaluation, ModelAccuracy } from "../types";
import { formatMonth, formatPercent, formatShortDay } from "../utils/format";
import { Outcome } from "../utils/scoreMatrix";

const PICKS: Record<Outcome, { label: string; color: string }> = {
  local: { label: "local", color: "bg-local" },
  empate: { label: "empate", color: "bg-empate" },
  visita: { label: "visita", color: "bg-visita" },
};

export default function ResultsView({ data }: { data: Results }) {
  if (data.results.length === 0) {
    return (
      <p className="max-w-prose py-10 text-suave">
        Esta competición no tiene resultados reales cargados todavía. Las europeas, el Brasileirão y el Mundial sí.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      {data.accuracy && <Accuracy accuracy={data.accuracy} />}
      <section aria-label="Últimos resultados">
        <h3 className="text-lg font-bold">Últimos partidos jugados</h3>
        <ul className="mt-2">
          {data.results.map((r) => (
            <ResultRow key={r.match.id} result={r} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function Accuracy({ accuracy: a }: { accuracy: ModelAccuracy }) {
  return (
    <section aria-label="Aciertos del modelo" className="lg:sticky lg:top-20">
      <p className="ancha cifras text-6xl leading-none">{formatPercent(a.hits / a.total)}</p>
      <p className="mt-3 max-w-prose">
        de aciertos en {a.total.toLocaleString("es-AR")} partidos, de {formatMonth(a.from)} a {formatMonth(a.to)}. Elegir
        siempre al local habría acertado el {formatPercent(a.homeWins / a.total)}.
      </p>
      <h3 className="mt-8 text-lg font-bold">¿Se cumple lo que dice?</h3>
      <p className="mt-1 text-[15px] text-suave">
        Aciertos según la seguridad del modelo. La marca vertical es lo que él mismo esperaba acertar.
      </p>
      <div className="mt-4 space-y-4">
        {a.bins
          .filter((b) => b.total > 0)
          .map((b) => (
            <div key={b.label}>
              <div className="cifras flex items-baseline justify-between gap-3 text-[15px]">
                <span>
                  {b.label} <span className="text-suave">({b.total} {b.total === 1 ? "partido" : "partidos"})</span>
                </span>
                <span className="font-bold">{formatPercent(b.hits / b.total)}</span>
              </div>
              <div
                className="relative mt-1.5 h-3 bg-linea"
                title={`Acertó ${formatPercent(b.hits / b.total)}; esperaba ${formatPercent(b.expected)}`}
              >
                <div className="barra h-full rounded-r bg-suave" style={{ width: `${(b.hits / b.total) * 100}%` }} />
                <span className="absolute -inset-y-1 w-[3px] bg-tinta ring-1 ring-fondo" style={{ left: `${b.expected * 100}%` }} />
              </div>
            </div>
          ))}
      </div>
      <p className="mt-6 text-sm text-suave">
        Cada partido se evalúa solo con los resultados anteriores a esa fecha.
      </p>
    </section>
  );
}

function ResultRow({ result: { match, pick, probabilities, hit } }: { result: MatchEvaluation }) {
  const p = pick && probabilities && { local: probabilities.homeWin, empate: probabilities.draw, visita: probabilities.awayWin }[pick];
  return (
    <li className="flex items-center gap-3 border-b border-linea py-3">
      <span className="cifras w-14 shrink-0 text-sm text-suave">{formatShortDay(match.date)}</span>
      <span className="min-w-0 flex-1 leading-6">
        <TeamLine name={match.homeTeam.name} goals={match.homeGoals} won={match.homeGoals > match.awayGoals} />
        <TeamLine name={match.awayTeam.name} goals={match.awayGoals} won={match.awayGoals > match.homeGoals} />
        {match.extra && <span className="block text-sm text-suave">Terminó {match.extra}</span>}
      </span>
      <span className="w-[6.5rem] shrink-0 border-l border-linea pl-3 text-sm leading-snug">
        {pick && p !== undefined ? (
          <>
            <span className="flex items-center gap-1.5 text-suave">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${PICKS[pick].color}`} aria-hidden />
              {PICKS[pick].label} {formatPercent(p)}
            </span>
            <span className={hit ? "font-bold" : "text-suave"}>{hit ? "Acertó" : "Falló"}</span>
          </>
        ) : (
          <span className="text-suave">Sin datos previos</span>
        )}
      </span>
    </li>
  );
}

function TeamLine({ name, goals, won }: { name: string; goals: number; won: boolean }) {
  return (
    <span className={`flex justify-between gap-3 ${won ? "font-bold" : ""}`}>
      <span className="truncate">{name}</span>
      <span className="cifras">{goals}</span>
    </span>
  );
}
