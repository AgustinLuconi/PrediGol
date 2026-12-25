import { getAllPredictions, getTeams } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import Flag from "../components/Flag";
import MatchesView from "../components/MatchesView";
import Segmented from "../components/Segmented";
import { MatchesSkeleton, TeamsSkeleton } from "../components/Skeletons";
import SourceBadge from "../components/SourceBadge";
import TeamsTable from "../components/TeamsTable";
import { useAsync } from "../hooks/useAsync";
import { Tab, navigate } from "../hooks/useRoute";
import { LeagueConfig } from "../types";

const TABS: { value: Tab; label: string }[] = [
  { value: "partidos", label: "Partidos" },
  { value: "equipos", label: "Equipos" },
];

export default function CompetitionScreen({ league, tab, match }: { league: LeagueConfig; tab: Tab; match?: number }) {
  const { slug } = league;
  const matches = useAsync(tab === "partidos" ? `predictions:${slug}` : null, () => getAllPredictions(slug));
  const teams = useAsync(tab === "equipos" ? `teams:${slug}` : null, () => getTeams(slug));
  const active = tab === "partidos" ? matches : teams;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="ancha flex items-center gap-3 text-[1.75rem] leading-tight sm:text-4xl">
            <Flag slug={slug} className="h-6 w-9" />
            {league.name}
          </h2>
          <div className="mt-2 min-h-6">
            {active.data && (
              <SourceBadge source={active.data.source} historicalMatchesUsed={active.data.historicalMatchesUsed} />
            )}
          </div>
        </div>
        <Segmented
          label="Sección"
          options={TABS}
          value={tab}
          onChange={(next) => navigate({ screen: "competicion", league: slug, tab: next })}
        />
      </div>

      {active.error && <ErrorBanner message={active.error} onRetry={active.retry} />}
      {!active.error && !active.data && (tab === "partidos" ? <MatchesSkeleton /> : <TeamsSkeleton />)}
      {tab === "partidos" && matches.data && (
        <MatchesView key={`${slug}-${match}`} matches={matches.data.predictions} initial={match} />
      )}
      {tab === "equipos" && teams.data && <TeamsTable key={slug} teams={teams.data.teams} league={slug} />}
    </>
  );
}
