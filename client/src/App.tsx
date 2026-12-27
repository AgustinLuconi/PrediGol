import { getLeagues } from "./api/client";
import ErrorBanner from "./components/ErrorBanner";
import LeagueNav from "./components/LeagueNav";
import Logo from "./components/Logo";
import MainNav from "./components/MainNav";
import { MatchesSkeleton } from "./components/Skeletons";
import ThemeToggle from "./components/ThemeToggle";
import { useFollowed } from "./hooks/storage";
import { useAsync } from "./hooks/useAsync";
import { Route, href, useRoute } from "./hooks/useRoute";
import CompetitionScreen from "./screens/CompetitionScreen";
import EnterScreen from "./screens/EnterScreen";
import GroupScreen from "./screens/GroupScreen";
import GroupsScreen from "./screens/GroupsScreen";
import HomeScreen from "./screens/HomeScreen";
import ModelScreen from "./screens/ModelScreen";
import ProdeScreen from "./screens/ProdeScreen";
import SimulatorScreen from "./screens/SimulatorScreen";
import TeamScreen from "./screens/TeamScreen";
import { LeagueConfig } from "./types";

/** Al elegir otra competición se conserva la pantalla en la que estás. */
function leagueHref(route: Route, league: string): string {
  if (route.screen === "simulador" || route.screen === "prode") return href({ screen: route.screen, league });
  if (route.screen === "equipo") return href({ screen: "competicion", league, tab: "equipos" });
  return href({ screen: "competicion", league, tab: route.screen === "competicion" ? route.tab : "partidos" });
}

export default function App() {
  const route = useRoute();
  const followed = useFollowed();
  const catalog = useAsync("leagues", getLeagues);
  const leagues = catalog.data?.leagues ?? [];
  const wanted = "league" in route ? route.league : undefined;
  const league =
    leagues.find((l) => l.slug === wanted) ?? leagues.find((l) => l.slug === followed[0]) ?? leagues[0];
  const withLeagues = ["competicion", "equipo", "simulador", "prode"].includes(route.screen);

  return (
    <div className="min-h-screen">
      <header className="fija-arriba sticky top-0 z-20 border-b border-linea bg-fondo">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-6 pl-4 pr-2 sm:px-6">
          <h1>
            <a href={href({ screen: "inicio" })} className="ancha flex items-center gap-2.5 text-lg">
              <Logo />
              PrediGol
            </a>
          </h1>
          {league && <MainNav route={route} league={league.slug} />}
          <div className="flex items-center">
            <a
              href={href({ screen: "modelo" })}
              aria-current={route.screen === "modelo" ? "page" : undefined}
              className={`flex h-11 items-center px-2 text-[15px] font-medium leading-tight transition-colors hover:text-tinta ${
                route.screen === "modelo" ? "text-tinta" : "text-suave"
              }`}
            >
              Cómo funciona
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div
        className={`mx-auto max-w-[1440px] ${
          withLeagues ? "xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:items-start xl:gap-10 xl:px-6 xl:pt-6" : ""
        }`}
      >
        {withLeagues && league && (
          <LeagueNav leagues={leagues} selected={league.slug} hrefFor={(slug) => leagueHref(route, slug)} />
        )}
        <main className={`px-4 pb-28 pt-4 sm:px-6 md:pb-16 ${withLeagues ? "xl:col-start-2 xl:p-0 xl:pb-16" : "sm:pt-8"}`}>
          {route.screen === "modelo" && <ModelScreen />}
          {route.screen !== "modelo" && catalog.error && <ErrorBanner message={catalog.error} onRetry={catalog.retry} />}
          {route.screen !== "modelo" && !league && !catalog.error && <MatchesSkeleton />}
          {league && <Screen route={route} league={league} leagues={leagues} />}

          <footer className="mt-14 max-w-prose text-sm text-suave">
            <p>Las probabilidades son estimaciones, no una garantía de resultado ni una recomendación para apostar.</p>
            <p className="mt-2">
              <a href="https://www.football-data.org" className="underline underline-offset-4 hover:text-tinta" lang="en">
                Football data provided by the Football-Data.org API
              </a>
              . También se usan datos abiertos de{" "}
              <a href="https://github.com/openfootball" className="underline underline-offset-4 hover:text-tinta">
                openfootball
              </a>{" "}
              y{" "}
              <a href="https://github.com/olbauday/FPL-Core-Insights" className="underline underline-offset-4 hover:text-tinta">
                FPL Core Insights (ocasiones, bajas y goleadores de la Premier)
              </a>
              .
            </p>
          </footer>
        </main>
      </div>
      {league && <MainNav bottom route={route} league={league.slug} />}
    </div>
  );
}

function Screen({ route, league, leagues }: { route: Route; league: LeagueConfig; leagues: LeagueConfig[] }) {
  switch (route.screen) {
    case "inicio":
      return <HomeScreen leagues={leagues} />;
    case "competicion":
      return <CompetitionScreen league={league} tab={route.tab} match={route.match} />;
    case "simulador":
      return <SimulatorScreen league={league} home={route.home} away={route.away} />;
    case "prode":
      return <ProdeScreen key={league.slug} league={league} />;
    case "equipo":
      return <TeamScreen league={league} teamId={route.team} />;
    case "grupos":
      return <GroupsScreen leagues={leagues} />;
    case "grupo":
      return <GroupScreen key={route.code} code={route.code} leagues={leagues} />;
    case "entrar":
      return <EnterScreen token={route.token} />;
    case "modelo":
      return null;
  }
}
