import { useEffect, useState } from "react";
import { DataSource, Fixture, LeagueConfig, PredictionResult, Team, TeamStats } from "./types";
import { getAllPredictions, getLeagues, getTeams } from "./api/client";
import LeagueSelector from "./components/LeagueSelector";
import MatchCard from "./components/MatchCard";
import TeamsTable from "./components/TeamsTable";
import SourceBadge from "./components/SourceBadge";
import Loader from "./components/Loader";
import ErrorBanner from "./components/ErrorBanner";

type Tab = "partidos" | "equipos";

export default function App() {
  const [leagues, setLeagues] = useState<LeagueConfig[]>([]);
  const [selectedLeague, setSelectedLeague] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("partidos");

  const [predictions, setPredictions] = useState<{ fixture: Fixture; prediction: PredictionResult }[]>([]);
  const [teams, setTeams] = useState<(Team & { stats: TeamStats | null })[]>([]);
  const [source, setSource] = useState<DataSource>("demo");
  const [historicalMatchesUsed, setHistoricalMatchesUsed] = useState<number | undefined>(undefined);

  const [loadingLeagues, setLoadingLeagues] = useState(true);
  const [loadingContent, setLoadingContent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingLeagues(true);
    getLeagues()
      .then(({ leagues }) => {
        setLeagues(leagues);
        setSelectedLeague(leagues[0]?.slug ?? null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingLeagues(false));
  }, []);

  useEffect(() => {
    if (!selectedLeague) return;
    let cancelled = false;
    setLoadingContent(true);
    setError(null);

    const load = async () => {
      try {
        if (tab === "partidos") {
          const { predictions, source, historicalMatchesUsed } = await getAllPredictions(selectedLeague);
          if (cancelled) return;
          setPredictions(predictions);
          setSource(source);
          setHistoricalMatchesUsed(historicalMatchesUsed);
        } else {
          const { teams, source, historicalMatchesUsed } = await getTeams(selectedLeague);
          if (cancelled) return;
          setTeams(teams);
          setSource(source);
          setHistoricalMatchesUsed(historicalMatchesUsed);
        }
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      } finally {
        if (!cancelled) setLoadingContent(false);
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [selectedLeague, tab]);

  const currentLeague = leagues.find((l) => l.slug === selectedLeague);

  return (
    <div className="min-h-screen bg-slate-950">
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-2xl">⚽</span>
              <div>
                <h1 className="text-lg font-bold text-slate-50">PrediGol</h1>
                <p className="text-xs text-slate-500">Predicciones estadísticas de partidos de fútbol</p>
              </div>
            </div>
            <SourceBadge source={source} historicalMatchesUsed={historicalMatchesUsed} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {loadingLeagues ? (
          <Loader label="Cargando competiciones..." />
        ) : (
          <>
            <LeagueSelector leagues={leagues} selected={selectedLeague} onSelect={setSelectedLeague} />

            {currentLeague && (
              <div className="mt-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-xl font-bold text-slate-100">
                    <span>{currentLeague.flag}</span>
                    {currentLeague.name}
                    <span className="text-sm font-normal text-slate-500">· {currentLeague.country}</span>
                  </h2>
                  <div className="flex gap-1 rounded-full bg-slate-900 p-1">
                    {(["partidos", "equipos"] as Tab[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`rounded-full px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                          tab === t ? "bg-pitch-500 text-white" : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {t === "partidos" ? "Próximos partidos" : "Tabla de equipos"}
                      </button>
                    ))}
                  </div>
                </div>

                {error && <ErrorBanner message={error} onRetry={() => setSelectedLeague(selectedLeague)} />}

                {!error && loadingContent && <Loader label="Calculando predicciones..." />}

                {!error && !loadingContent && tab === "partidos" && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {predictions.length === 0 ? (
                      <p className="text-slate-500">No hay partidos próximos disponibles para esta competición.</p>
                    ) : (
                      predictions.map(({ fixture, prediction }) => (
                        <MatchCard key={fixture.id} fixture={fixture} prediction={prediction} />
                      ))
                    )}
                  </div>
                )}

                {!error && !loadingContent && tab === "equipos" && <TeamsTable teams={teams} />}
              </div>
            )}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-center text-xs text-slate-600">
        Las predicciones se calculan con un modelo estadístico de Poisson basado en el rendimiento
        histórico de cada equipo. Son estimaciones probabilísticas, no garantías de resultado.
      </footer>
    </div>
  );
}
