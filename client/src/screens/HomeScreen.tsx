import { useMemo, useState } from "react";
import { getAllPredictions } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import Flag from "../components/Flag";
import { MatchRow, OutcomeHeaders, topProbability, totalGoals } from "../components/MatchList";
import OutcomeBands from "../components/OutcomeBands";
import PickReminder from "../components/PickReminder";
import ScreenTitle from "../components/ScreenTitle";
import Segmented from "../components/Segmented";
import { MatchesSkeleton } from "../components/Skeletons";
import SourceBadge from "../components/SourceBadge";
import TeamBadge from "../components/TeamBadge";
import { toggleFollowed, useFollowed } from "../hooks/storage";
import { useAsyncMany } from "../hooks/useAsync";
import { href, navigate } from "../hooks/useRoute";
import { LeagueConfig, MatchPrediction } from "../types";
import { formatDay, kickoffTime } from "../utils/format";

type Highlight = "definido" | "parejo" | "goles";

const HIGHLIGHTS: { value: Highlight; label: string }[] = [
  { value: "definido", label: "Más definido" },
  { value: "parejo", label: "Más parejo" },
  { value: "goles", label: "Más goles" },
];

const SCORE: Record<Highlight, (m: MatchPrediction) => number> = {
  definido: topProbability,
  parejo: (m) => -Math.abs(m.prediction.probabilities.homeWin - m.prediction.probabilities.awayWin),
  goles: totalGoals,
};

const weekday = new Intl.DateTimeFormat("es-AR", { weekday: "short" });

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function HomeScreen({ leagues }: { leagues: LeagueConfig[] }) {
  const followed = useFollowed();
  const [choosing, setChoosing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<Highlight>("definido");

  const active = leagues.filter((l) => followed.includes(l.slug));
  const { loaded, errors, loading, retry } = useAsyncMany(
    active.map((l) => `predictions:${l.slug}`),
    (key) => getAllPredictions(key.split(":")[1])
  );

  const byDay = useMemo(() => {
    const days = new Map<string, MatchPrediction[]>();
    loaded
      .flatMap((r) => r.predictions)
      .sort((a, b) => a.fixture.date.localeCompare(b.fixture.date))
      .forEach((m) => {
        const key = dayKey(m.fixture.date);
        days.set(key, [...(days.get(key) ?? []), m]);
      });
    return days;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded.length, followed]);

  const current = day && byDay.has(day) ? day : [...byDay.keys()][0];
  const matches = current ? byDay.get(current)! : [];
  const featured = matches.reduce<MatchPrediction | null>(
    (best, m) => (!best || SCORE[highlight](m) > SCORE[highlight](best) ? m : best),
    null
  );
  const demo = new Set(loaded.filter((r) => r.source === "demo").map((r) => r.league.slug));
  // Si hay varias fuentes, se muestra la que tiene los resultados más viejos.
  const source = [...loaded].sort((a, b) => (a.resultsUntil ?? "9").localeCompare(b.resultsUntil ?? "9"))[0];
  const allDemo = loaded.length > 0 && demo.size === loaded.length;

  return (
    <>
      <PickReminder />
      <div className="flex flex-wrap items-start justify-between gap-x-8">
        <ScreenTitle detail={source && <SourceBadge source={source.source} resultsUntil={source.resultsUntil} />}>Próximos partidos</ScreenTitle>
        <button
          onClick={() => setChoosing(!choosing)}
          aria-expanded={choosing}
          className="mb-5 h-11 rounded-md px-4 text-[15px] font-semibold ring-1 ring-inset ring-linea transition-colors hover:bg-panel"
        >
          {choosing ? "Listo" : `Seguís ${active.length} de ${leagues.length} competiciones`}
        </button>
      </div>

      {choosing && (
        <div className="desplegar mb-6 flex flex-wrap gap-2">
          {leagues.map((l) => {
            const on = followed.includes(l.slug);
            return (
              <button
                key={l.slug}
                aria-pressed={on}
                onClick={() => toggleFollowed(l.slug)}
                className={`flex h-11 items-center gap-2.5 rounded-md px-3 text-[15px] font-medium transition-colors ${
                  on ? "bg-tinta text-panel" : "bg-panel ring-1 ring-inset ring-linea"
                }`}
              >
                <Flag slug={l.slug} />
                {l.name}
              </button>
            );
          })}
        </div>
      )}

      {errors.length > 0 && !loading && (
        <div className="mb-6">
          <ErrorBanner message={errors[0]} onRetry={retry} />
        </div>
      )}
      {active.length === 0 && <p className="py-10 text-suave">No seguís ninguna competición. Elegí al menos una para ver sus partidos acá.</p>}
      {loading && loaded.length === 0 && <MatchesSkeleton />}

      {featured && (
        <>
          <div role="group" aria-label="Día" className="sin-barra -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {[...byDay].map(([key, list]) => {
              const date = new Date(list[0].fixture.date);
              const on = key === current;
              return (
                <button
                  key={key}
                  aria-pressed={on}
                  aria-label={`${formatDay(list[0].fixture.date)}, ${list.length} partidos`}
                  onClick={() => setDay(key)}
                  className={`flex w-24 shrink-0 flex-col items-start rounded-md px-3 py-2.5 text-left transition-colors focus-visible:-outline-offset-2 ${
                    on ? "bg-tinta text-panel" : "bg-panel hover:bg-linea"
                  }`}
                >
                  <span className="text-sm">{weekday.format(date)}</span>
                  <span className="ancha cifras text-3xl leading-tight">{date.getDate()}</span>
                  <span className={`text-[13px] ${on ? "" : "text-suave"}`}>
                    {list.length} {list.length === 1 ? "partido" : "partidos"}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
            <section aria-label="Partido destacado" className="lg:sticky lg:top-20">
              <div className="sin-barra mb-2 overflow-x-auto">
                <Segmented variant="filtro" label="Destacar" options={HIGHLIGHTS} value={highlight} onChange={setHighlight} />
              </div>
              <Featured demo={!allDemo && demo.has(featured.fixture.leagueSlug)} match={featured} league={leagues.find((l) => l.slug === featured.fixture.leagueSlug)} />
            </section>

            <section aria-label="Partidos del día">
              <div className="pt-3">
                <OutcomeHeaders />
              </div>
              {active.map((l) => {
                const list = matches.filter((m) => m.fixture.leagueSlug === l.slug);
                if (list.length === 0) return null;
                return (
                  <div key={l.slug} className="mb-6 first-of-type:-mt-5">
                    <a
                      href={href({ screen: "competicion", league: l.slug, tab: "partidos" })}
                      className="mb-1 inline-flex max-w-[55%] items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline"
                    >
                      <Flag slug={l.slug} />
                      <span className="truncate">{l.name}</span>
                    </a>
                    {demo.has(l.slug) && !allDemo && <p className="text-sm text-suave">Datos de ejemplo</p>}
                    <ul>
                      {list.map((m) => (
                        <li key={m.fixture.id} className="border-b border-linea">
                          <MatchRow match={m} onSelect={() => openMatch(m)} />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          </div>
        </>
      )}
    </>
  );
}

const openMatch = ({ fixture }: MatchPrediction) =>
  navigate({ screen: "competicion", league: fixture.leagueSlug, tab: "partidos", match: fixture.id });

function Featured({ match, league, demo }: { match: MatchPrediction; league?: LeagueConfig; demo: boolean }) {
  const { fixture, prediction } = match;
  const { home, away } = prediction.mostLikelyScore;
  return (
    <article className="overflow-hidden rounded-lg bg-panel">
      <div className="p-4 sm:p-6">
        <p className="flex items-center gap-2 text-sm text-suave">
          {league && <Flag slug={league.slug} />}
          {league?.name}, {kickoffTime(fixture)}{demo && " (datos de ejemplo)"}
        </p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <TeamBadge team={fixture.homeTeam} size={52} />
          <p className="text-center">
            <span className="ancha cifras block whitespace-nowrap text-5xl leading-none sm:text-6xl">
              {home}-{away}
            </span>
            <span className="mt-1.5 block text-sm text-suave">Más probable</span>
          </p>
          <TeamBadge team={fixture.awayTeam} size={52} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <h3 className="ancha text-lg leading-tight sm:text-2xl">{fixture.homeTeam.name}</h3>
          <h3 className="ancha text-right text-lg leading-tight sm:text-2xl">{fixture.awayTeam.name}</h3>
        </div>
      </div>
      <OutcomeBands probabilities={prediction.probabilities} />
      <div className="p-4 sm:px-6">
        <button onClick={() => openMatch(match)} className="h-12 w-full rounded-md bg-tinta px-6 font-semibold text-panel transition-opacity hover:opacity-85 sm:w-auto">
          Ver análisis
        </button>
      </div>
    </article>
  );
}
