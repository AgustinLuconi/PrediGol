import { getAllPredictions, getResults, getScorers, getStandings, getTeams } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import Flag from "../components/Flag";
import MatchesView from "../components/MatchesView";
import Segmented from "../components/Segmented";
import { MatchesSkeleton, TeamsSkeleton } from "../components/Skeletons";
import ResultsView from "../components/ResultsView";
import ScorersTable from "../components/ScorersTable";
import SourceBadge from "../components/SourceBadge";
import StandingsTable from "../components/StandingsTable";
import TeamsTable from "../components/TeamsTable";
import { useAsync } from "../hooks/useAsync";
import { Tab, navigate } from "../hooks/useRoute";
import { DataSource, LeagueConfig } from "../types";

const TABS: { value: Tab; label: string }[] = [
  { value: "partidos", label: "Partidos" },
  { value: "tabla", label: "Tabla" },
  { value: "resultados", label: "Resultados" },
  { value: "goleadores", label: "Goleadores" },
  { value: "equipos", label: "Equipos" },
];

export default function CompetitionScreen({ league, tab: wanted, match }: { league: LeagueConfig; tab: Tab; match?: number }) {
  const { slug } = league;
  // Las copas no tienen una tabla única, y solo hay goleadores de la Premier.
  const tabs = TABS.filter(
    (t) => (t.value !== "tabla" || league.tier === "liga") && (t.value !== "goleadores" || slug === "premier-league")
  );
  const tab = tabs.some((t) => t.value === wanted) ? wanted : "partidos";
  const matches = useAsync(tab === "partidos" ? `predictions:${slug}` : null, () => getAllPredictions(slug));
  const teams = useAsync(tab === "equipos" ? `teams:${slug}` : null, () => getTeams(slug));
  const results = useAsync(tab === "resultados" ? `results:${slug}` : null, () => getResults(slug));
  const standings = useAsync(tab === "tabla" ? `standings:${slug}` : null, () => getStandings(slug));
  const scorers = useAsync(tab === "goleadores" ? `scorers:${slug}` : null, () => getScorers(slug));
  const active = { partidos: matches, tabla: standings, resultados: results, goleadores: scorers, equipos: teams }[tab];
  const data = active.data as { source?: DataSource; historicalMatchesUsed?: number; resultsUntil?: string } | null;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="ancha flex items-center gap-3 text-[1.75rem] leading-tight sm:text-4xl">
            <Flag slug={slug} className="h-6 w-9" />
            {league.name}
          </h2>
          <div className="mt-2 min-h-6">
            {data?.source && (
              <SourceBadge
                source={data.source}
                historicalMatchesUsed={data.historicalMatchesUsed}
                resultsUntil={data.resultsUntil}
              />
            )}
            {scorers.data && <p className="text-[15px] text-suave">Datos de FPL Core Insights, hasta la fecha {scorers.data.gameweek}</p>}
          </div>
        </div>
        <div className="sin-barra -mx-4 max-w-[100vw] overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented
            label="Sección"
            options={tabs}
            value={tab}
            onChange={(next) => navigate({ screen: "competicion", league: slug, tab: next })}
          />
        </div>
      </div>

      {active.error && <ErrorBanner message={active.error} onRetry={active.retry} />}
      {!active.error && !active.data && (tab === "partidos" ? <MatchesSkeleton /> : <TeamsSkeleton />)}
      {tab === "partidos" && matches.data && (
        <MatchesView key={`${slug}-${match}`} matches={matches.data.predictions} initial={match} />
      )}
      {tab === "resultados" && results.data && <ResultsView key={slug} data={results.data} />}
      {tab === "tabla" && standings.data && <StandingsTable key={slug} data={standings.data} league={slug} />}
      {tab === "goleadores" && scorers.data && <ScorersTable players={scorers.data.players} league={slug} />}
      {tab === "equipos" && teams.data && <TeamsTable key={slug} teams={teams.data.teams} league={slug} />}
    </>
  );
}
