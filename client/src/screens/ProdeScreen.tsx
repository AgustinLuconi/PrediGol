import { useState } from "react";
import { getAllPredictions } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import PastPicks from "../components/PastPicks";
import PickButtons from "../components/PickButtons";
import ProdeTabs from "../components/ProdeTabs";
import ScreenTitle from "../components/ScreenTitle";
import { TeamsSkeleton } from "../components/Skeletons";
import { setPicks, usePicks } from "../hooks/storage";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { useAsync } from "../hooks/useAsync";
import { LeagueConfig, MatchPrediction } from "../types";
import { formatDecimal, formatPercent, formatShortDay, kickoffTime } from "../utils/format";
import { Outcome, favorite } from "../utils/scoreMatrix";

const NAMES: Record<Outcome, string> = { local: "local", empate: "empate", visita: "visita" };
const LETTERS: Record<Outcome, string> = { local: "L", empate: "E", visita: "V" };

function chance({ prediction: { probabilities: p } }: MatchPrediction, outcome: Outcome): number {
  return outcome === "local" ? p.homeWin : outcome === "empate" ? p.draw : p.awayWin;
}

export default function ProdeScreen({ league }: { league: LeagueConfig }) {
  const { data, error, retry } = useAsync(`predictions:${league.slug}`, () => getAllPredictions(league.slug));
  const picks = usePicks();
  const matches = data?.predictions ?? [];
  const chosen = matches.flatMap((match) => {
    const outcome = picks[match.fixture.id]?.outcome;
    return outcome ? [{ match, outcome }] : [];
  });
  const agree = chosen.filter((c) => favorite(c.match.prediction.probabilities) === c.outcome).length;
  const expected = chosen.reduce((sum, c) => sum + chance(c.match, c.outcome), 0);

  return (
    <>
      <ProdeTabs value="solo" />
      <ScreenTitle
        detail={`Elegí local, empate o visita en cada partido de ${league.name}. Tus pronósticos quedan guardados en este navegador.`}
      >
        Mi Prode
      </ScreenTitle>
      {error && <ErrorBanner message={error} onRetry={retry} />}
      {!error && !data && <TeamsSkeleton />}
      {data && matches.length === 0 && <p className="py-10 text-suave">No hay partidos programados en esta competición. Elegí otra.</p>}

      {data && <PastPicks league={league.slug} upcoming={matches.map((m) => m.fixture.id)} />}

      {matches.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.500fr)_minmax(0,1fr)] lg:items-start">
          <ul className="rounded-lg bg-panel px-4 sm:px-6">
            {matches.map((match) => (
              <Ticket key={match.fixture.id} match={match} />
            ))}
          </ul>
          <Summary matches={matches} chosen={chosen} agree={agree} expected={expected} league={league.name} />
        </div>
      )}
    </>
  );
}

function Ticket({ match }: { match: MatchPrediction }) {
  const { fixture, prediction } = match;
  const best = favorite(prediction.probabilities);
  return (
    <li className="flex items-center gap-4 border-b border-linea py-3.5 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">{fixture.homeTeam.name}</p>
        <p className="font-semibold leading-snug">{fixture.awayTeam.name}</p>
        <p className="cifras mt-1 text-sm text-suave">
          {formatShortDay(fixture.date)}, {kickoffTime(fixture)}. Modelo: {NAMES[best]} {formatPercent(chance(match, best))}
        </p>
      </div>
      <PickButtons match={match} />
    </li>
  );
}

interface SummaryProps {
  matches: MatchPrediction[];
  chosen: { match: MatchPrediction; outcome: Outcome }[];
  agree: number;
  expected: number;
  league: string;
}

function Summary({ matches, chosen, agree, expected, league }: SummaryProps) {
  const [copied, setCopied] = useState<"si" | "no" | null>(null);
  const shown = useAnimatedNumber(expected, 400);
  const done = chosen.length;
  const total = matches.length;

  const complete = () =>
    setPicks(
      matches
        .filter((m) => !chosen.some((c) => c.match === m))
        .map((match) => ({ match, outcome: favorite(match.prediction.probabilities) }))
    );
  const copy = async () => {
    const lines = chosen.map(({ match: { fixture: f }, outcome }) => `${LETTERS[outcome]}  ${f.homeTeam.name} - ${f.awayTeam.name}`);
    try {
      await navigator.clipboard.writeText(`Mi Prode, ${league}\n${lines.join("\n")}`);
      setCopied("si");
    } catch {
      setCopied("no");
    }
    setTimeout(() => setCopied(null), 2500);
  };
  const secondary = "h-11 rounded-md px-4 font-semibold ring-1 ring-inset ring-linea transition-colors hover:bg-panel";

  return (
    <section aria-label="Resumen" className="lg:sticky lg:top-20">
      <p className="ancha cifras text-5xl leading-none">
        {done}
        <span className="text-2xl text-suave"> de {total}</span>
      </p>
      <p className="mt-2 text-suave">partidos pronosticados</p>
      <div className="mt-4 flex gap-[3px]" aria-hidden>
        {matches.map((m, i) => (
          <span key={m.fixture.id} className={`h-2 flex-1 transition-colors duration-300 ${i < done ? "bg-tinta" : "bg-linea"}`} />
        ))}
      </div>

      {done > 0 && (
        <dl className="cifras mt-6 space-y-3">
          <div className="flex items-baseline justify-between gap-4 border-b border-linea pb-3">
            <dt>Coincidís con el modelo</dt>
            <dd className="text-xl font-bold">{agree} de {done}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-b border-linea pb-3">
            <dt>Aciertos esperados</dt>
            <dd className="text-xl font-bold">{formatDecimal(shown, 1)}</dd>
          </div>
        </dl>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {done < total && (
          <button onClick={complete} className="h-11 rounded-md bg-tinta px-4 font-semibold text-panel transition-opacity hover:opacity-85">
            Completar con el modelo
          </button>
        )}
        {done > 0 && (
          <>
            <button onClick={copy} className={secondary} aria-live="polite">
              {copied === "si" ? "Copiado" : copied === "no" ? "No se pudo copiar" : "Copiar mi Prode"}
            </button>
            <button onClick={() => setPicks(chosen.map((c) => ({ match: c.match, outcome: null })))} className={secondary}>
              Borrar
            </button>
          </>
        )}
      </div>
      <p className="mt-6 text-sm text-suave">
        Los aciertos esperados suman la probabilidad que el modelo le da a cada elección tuya. Cuando se juegue el
        partido, sumás un punto por cada acierto.
      </p>
    </section>
  );
}
