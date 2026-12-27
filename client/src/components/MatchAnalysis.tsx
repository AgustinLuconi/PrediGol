import { useState } from "react";
import { MatchPrediction, MatchResult, Team } from "../types";
import { formatDay, formatDecimal, formatPercent, kickoffTime } from "../utils/format";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { Outcome } from "../utils/scoreMatrix";
import { href } from "../hooks/useRoute";
import FormBadges from "./FormBadges";
import MatchPreview from "./MatchPreview";
import OutcomeBands from "./OutcomeBands";
import PickButtons from "./PickButtons";
import ScoreMatrix from "./ScoreMatrix";
import TeamBadge from "./TeamBadge";

const CONFIDENCE = {
  baja: "Confianza baja: hay menos de 10 partidos analizados entre los dos equipos.",
  media: "Confianza media: hay menos de 30 partidos analizados entre los dos equipos.",
  alta: "Confianza alta: hay 30 partidos o más analizados entre los dos equipos.",
};

export default function MatchAnalysis({ match, simulated }: { match: MatchPrediction; simulated?: boolean }) {
  const { fixture, prediction } = match;
  const [hovered, setHovered] = useState<Outcome | null>(null);
  const context = [fixture.round, fixture.venue].filter(Boolean).join(", ");

  return (
    <article aria-label={`${prediction.homeTeam} contra ${prediction.awayTeam}`} className="overflow-hidden rounded-lg bg-panel">
      <header className="p-4 sm:p-6">
        <p className="text-sm text-suave">
          {simulated
            ? "Partido simulado"
            : `${formatDay(fixture.date)}, ${kickoffTime(fixture)}${context && `. ${context}`}`}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <TeamName team={fixture.homeTeam} />
          <TeamName team={fixture.awayTeam} right />
        </div>
      </header>

      <OutcomeBands probabilities={prediction.probabilities} active={hovered} onActive={setHovered} />

      <div className="space-y-8 p-4 pt-6 sm:p-6">
        {!simulated && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h3 className="text-lg font-bold">Tu pronóstico</h3>
            <PickButtons match={match} />
          </div>
        )}
        {!simulated && <MatchPreview fixture={fixture} />}
        <ScoreMatrix prediction={prediction} highlight={hovered} />

        <div className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
          <section>
            <h3 className="text-lg font-bold">Goles esperados</h3>
            <ExpectedGoals name={prediction.homeTeam} value={prediction.homeExpectedGoals} color="bg-local" form={prediction.form.home} />
            <ExpectedGoals name={prediction.awayTeam} value={prediction.awayExpectedGoals} color="bg-visita" form={prediction.form.away} />
          </section>
          <section>
            <h3 className="text-lg font-bold">Goles en el partido</h3>
            <dl className="mt-3 space-y-3">
              {prediction.overUnder.map((o) => (
                <Chance key={o.line} label={`${Math.ceil(o.line)} o más`} value={o.over} />
              ))}
              <Chance label="Anotan los dos" value={prediction.bothTeamsToScore.yes} />
            </dl>
          </section>
        </div>

        <p className="border-t border-linea pt-4 text-sm text-suave">{CONFIDENCE[prediction.confidence]}</p>
      </div>
    </article>
  );
}

function TeamName({ team, right }: { team: Team; right?: boolean }) {
  return (
    <div className={`flex flex-col gap-2 ${right ? "items-end text-right" : ""}`}>
      <TeamBadge team={team} size={40} />
      <h2 className="ancha max-w-full text-xl leading-tight [overflow-wrap:anywhere] sm:text-2xl">
        <a href={href({ screen: "equipo", league: team.leagueSlug, team: team.id })} className="underline-offset-4 hover:underline">
          {team.name}
        </a>
      </h2>
    </div>
  );
}

function ExpectedGoals({ name, value, color, form }: { name: string; value: number; color: string; form: MatchResult[] }) {
  const shown = useAnimatedNumber(value);
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[15px]">{name}</span>
        <span className="ancha cifras text-xl">{formatDecimal(shown)}</span>
      </div>
      <div className="mt-1 h-2 bg-fondo">
        <div className={`barra h-full ${color}`} style={{ width: `${Math.min(100, (value / 4) * 100)}%` }} />
      </div>
      {form.length > 0 && (
        <div className="mt-2 flex items-center justify-between gap-3 text-sm text-suave">
          <span>Últimos partidos</span>
          <FormBadges form={form} />
        </div>
      )}
    </div>
  );
}

function Chance({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-[15px]">
        <dt>{label}</dt>
        <dd className="cifras font-semibold">{formatPercent(value)}</dd>
      </div>
      <div className="mt-1 h-2 bg-fondo" aria-hidden>
        <div className="barra h-full bg-tinta" style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}
