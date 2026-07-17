import { PredictionResult } from "../types";
import { formatPercent } from "../utils/format";

const CONFIDENCE_STYLES: Record<PredictionResult["confidence"], string> = {
  baja: "text-amber-300 bg-amber-500/10",
  media: "text-sky-300 bg-sky-500/10",
  alta: "text-pitch-300 bg-pitch-500/10",
};

export default function PredictionDetails({ prediction }: { prediction: PredictionResult }) {
  return (
    <div className="grid gap-6 border-t border-slate-800 pt-4 md:grid-cols-2">
      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Goles esperados (xG del modelo)
        </h4>
        <div className="flex items-center justify-between rounded-lg bg-slate-900 p-3">
          <div className="text-center">
            <div className="text-2xl font-bold text-pitch-300">{prediction.homeExpectedGoals}</div>
            <div className="text-xs text-slate-500">{prediction.homeTeam}</div>
          </div>
          <div className="text-slate-600">vs</div>
          <div className="text-center">
            <div className="text-2xl font-bold text-amber-300">{prediction.awayExpectedGoals}</div>
            <div className="text-xs text-slate-500">{prediction.awayTeam}</div>
          </div>
        </div>

        <h4 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Marcadores más probables
        </h4>
        <ul className="space-y-1.5">
          {prediction.scoreProbabilities.map((s, idx) => (
            <li key={idx} className="flex items-center justify-between text-sm">
              <span className="font-mono text-slate-200">
                {s.home} - {s.away}
              </span>
              <span className="flex-1 mx-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <span
                  className="block h-full rounded-full bg-pitch-500"
                  style={{ width: `${(s.probability / prediction.scoreProbabilities[0].probability) * 100}%` }}
                />
              </span>
              <span className="text-slate-400">{formatPercent(s.probability)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Goles totales</h4>
        <div className="space-y-1.5">
          {prediction.overUnder.map((o) => (
            <div key={o.line} className="flex items-center justify-between text-sm">
              <span className="text-slate-300">Más/menos de {o.line} goles</span>
              <span className="text-slate-400">
                <span className="text-pitch-300">Más {formatPercent(o.over)}</span> ·{" "}
                <span className="text-amber-300">Menos {formatPercent(o.under)}</span>
              </span>
            </div>
          ))}
        </div>

        <h4 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Ambos equipos anotan
        </h4>
        <div className="flex items-center justify-between text-sm">
          <span className="text-pitch-300">Sí: {formatPercent(prediction.bothTeamsToScore.yes)}</span>
          <span className="text-amber-300">No: {formatPercent(prediction.bothTeamsToScore.no)}</span>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Confianza del modelo (según partidos analizados)
          </span>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${CONFIDENCE_STYLES[prediction.confidence]}`}>
            {prediction.confidence}
          </span>
        </div>
      </div>
    </div>
  );
}
