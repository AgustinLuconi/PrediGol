import { getTeams, simulateMatch } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import MatchAnalysis from "../components/MatchAnalysis";
import PlayMatch from "../components/PlayMatch";
import ScreenTitle from "../components/ScreenTitle";
import { MatchesSkeleton } from "../components/Skeletons";
import SourceBadge from "../components/SourceBadge";
import { useAsync } from "../hooks/useAsync";
import { navigate } from "../hooks/useRoute";
import { LeagueConfig, TeamWithStats } from "../types";

interface Props {
  league: LeagueConfig;
  home?: number;
  away?: number;
}

export default function SimulatorScreen({ league, home, away }: Props) {
  const { slug } = league;
  const { data, error, retry } = useAsync(`teams:${slug}`, () => getTeams(slug));
  const teams = data ? [...data.teams].sort((a, b) => a.name.localeCompare(b.name, "es")) : [];

  // Sin elección (o con un equipo que no está), arranca con los dos primeros disponibles.
  const homeTeam = teams.find((t) => t.id === home) ?? data?.teams.find((t) => t.id !== away);
  const awayTeam = teams.find((t) => t.id === away && t !== homeTeam) ?? data?.teams.find((t) => t.id !== homeTeam?.id);
  const pair = homeTeam && awayTeam ? `${homeTeam.id}-${awayTeam.id}` : null;
  const result = useAsync(pair && `sim:${slug}:${pair}`, () => simulateMatch(slug, homeTeam!.id, awayTeam!.id));

  const choose = (h: number, a: number) =>
    navigate({ screen: "simulador", league: slug, home: h, away: a }, { replace: true });

  return (
    <>
      <ScreenTitle
        detail={
          <>
            <p>Enfrentá a dos equipos cualquiera de {league.name}.</p>
            {data && <div className="mt-1"><SourceBadge source={data.source} historicalMatchesUsed={data.historicalMatchesUsed} resultsUntil={data.resultsUntil} /></div>}
          </>
        }
      >
        Simulador
      </ScreenTitle>

      {error && <ErrorBanner message={error} onRetry={retry} />}
      {!error && !data && <MatchesSkeleton />}
      {data && !pair && <p className="py-10 text-suave">Hacen falta al menos dos equipos cargados para simular.</p>}

      {homeTeam && awayTeam && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.100fr)] lg:items-start lg:gap-8">
          <div className="space-y-6 lg:sticky lg:top-20">
            <div className="grid grid-cols-[minmax(0,1fr)_2.750rem] items-center gap-x-3 gap-y-2">
              <TeamSelect label="Local" color="bg-local" teams={teams} value={homeTeam.id} other={awayTeam.id} onChange={(id) => choose(id, awayTeam.id)} />
              <button
                onClick={() => choose(awayTeam.id, homeTeam.id)}
                aria-label="Invertir localía"
                className="group row-span-2 flex h-full min-h-11 items-center justify-center rounded-md bg-panel ring-1 ring-inset ring-linea transition-colors hover:bg-linea"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 transition-transform duration-300 group-active:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" />
                </svg>
              </button>
              <TeamSelect label="Visita" color="bg-visita" teams={teams} value={awayTeam.id} other={homeTeam.id} onChange={(id) => choose(homeTeam.id, id)} />
            </div>
            {result.data && <PlayMatch key={pair} prediction={result.data.prediction} />}
          </div>
          <div>
            {result.error && <ErrorBanner message={result.error} onRetry={result.retry} />}
            {!result.error && !result.data && <div className="esqueleto h-[640px]" />}
            {result.data && <MatchAnalysis match={result.data} simulated />}
          </div>
        </div>
      )}
    </>
  );
}

interface SelectProps {
  label: string;
  color: string;
  teams: TeamWithStats[];
  value: number;
  other: number;
  onChange: (id: number) => void;
}

function TeamSelect({ label, color, teams, value, other, onChange }: SelectProps) {
  return (
    <label className={`relative block rounded-md text-white ${color}`}>
      <span className="pointer-events-none absolute left-4 top-2.5 text-sm">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="ancha h-[4.500rem] w-full cursor-pointer appearance-none truncate rounded-md bg-transparent pb-2 pl-4 pr-10 pt-7 text-xl"
      >
        {teams.map((t) => (
          <option key={t.id} value={t.id} disabled={t.id === other} className="bg-panel text-tinta">
            {t.name}
          </option>
        ))}
      </select>
      <svg viewBox="0 0 10 6" className="pointer-events-none absolute bottom-5 right-4 h-2 w-3.5" aria-hidden>
        <path d="M0 0h10L5 6z" fill="currentColor" />
      </svg>
    </label>
  );
}
