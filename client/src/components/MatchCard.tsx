import { useState } from "react";
import { Fixture, PredictionResult } from "../types";
import { formatMatchDate } from "../utils/format";
import TeamBadge from "./TeamBadge";
import ProbabilityBar from "./ProbabilityBar";
import PredictionDetails from "./PredictionDetails";

interface Props {
  fixture: Fixture;
  prediction: PredictionResult;
}

export default function MatchCard({ fixture, prediction }: Props) {
  const [expanded, setExpanded] = useState(false);

  return (
    <article className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 transition-colors hover:border-slate-700">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full flex-col gap-3 text-left"
        aria-expanded={expanded}
      >
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{fixture.round}</span>
          <span>{formatMatchDate(fixture.date)}</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <TeamBadge name={fixture.homeTeam.name} />
            <span className="truncate font-medium text-slate-100">{fixture.homeTeam.name}</span>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 font-mono text-xs text-slate-400">
            {prediction.homeExpectedGoals} - {prediction.awayExpectedGoals}
          </span>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
            <span className="truncate font-medium text-slate-100">{fixture.awayTeam.name}</span>
            <TeamBadge name={fixture.awayTeam.name} />
          </div>
        </div>

        <ProbabilityBar
          homeWin={prediction.probabilities.homeWin}
          draw={prediction.probabilities.draw}
          awayWin={prediction.probabilities.awayWin}
          homeLabel={fixture.homeTeam.shortName}
          awayLabel={fixture.awayTeam.shortName}
        />

        <span className="text-center text-xs text-slate-500">
          {expanded ? "Ocultar análisis completo ▲" : "Ver análisis completo ▼"}
        </span>
      </button>

      {expanded && (
        <div className="mt-4">
          <PredictionDetails prediction={prediction} />
        </div>
      )}
    </article>
  );
}
