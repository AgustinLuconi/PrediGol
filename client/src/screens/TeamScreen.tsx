import { useState } from "react";
import { getAllPredictions, getScorers, getStandings, getTeams } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import FormBadges from "../components/FormBadges";
import { MatchRow } from "../components/MatchList";
import { TeamsSkeleton } from "../components/Skeletons";
import SourceBadge from "../components/SourceBadge";
import TeamBadge from "../components/TeamBadge";
import { useAsync } from "../hooks/useAsync";
import { href, navigate } from "../hooks/useRoute";
import { LeagueConfig, Scorer, Standings, TeamStats, TeamWithStats } from "../types";
import { formatChance, formatDecimal } from "../utils/format";

const per = (goals: number, matches: number) => (matches > 0 ? goals / matches : 0);
const rates = (s: TeamStats) => {
  const played = s.homeMatchesPlayed + s.awayMatchesPlayed;
  return {
    homeFor: per(s.goalsScoredHome, s.homeMatchesPlayed),
    homeAgainst: per(s.goalsConcededHome, s.homeMatchesPlayed),
    awayFor: per(s.goalsScoredAway, s.awayMatchesPlayed),
    awayAgainst: per(s.goalsConcededAway, s.awayMatchesPlayed),
    scored: per(s.goalsScoredHome + s.goalsScoredAway, played),
    conceded: per(s.goalsConcededHome + s.goalsConcededAway, played),
  };
};
type Rates = ReturnType<typeof rates>;
interface Entry {
  team: TeamWithStats;
  rates: Rates;
}

const mean = (entries: Entry[], key: keyof Rates) => entries.reduce((s, e) => s + e.rates[key], 0) / entries.length;

export default function TeamScreen({ league, teamId }: { league: LeagueConfig; teamId: number }) {
  const { slug } = league;
  const teams = useAsync(`teams:${slug}`, () => getTeams(slug));
  const matches = useAsync(`predictions:${slug}`, () => getAllPredictions(slug));

  const standings = useAsync(league.tier === "liga" ? `standings:${slug}` : null, () => getStandings(slug));
  const scorers = useAsync(slug === "premier-league" ? `scorers:${slug}` : null, () => getScorers(slug));

  if (teams.error) return <ErrorBanner message={teams.error} onRetry={teams.retry} />;
  if (!teams.data) return <TeamsSkeleton />;

  const team = teams.data.teams.find((t) => t.id === teamId);
  const listing = href({ screen: "competicion", league: slug, tab: "equipos" });
  if (!team) {
    return (
      <p className="py-10 text-suave">
        Ese equipo no está en {league.name}. <a href={listing} className="font-semibold text-tinta underline">Ver todos los equipos</a>
      </p>
    );
  }

  const entries: Entry[] = teams.data.teams.flatMap((t) =>
    t.stats && t.stats.homeMatchesPlayed + t.stats.awayMatchesPlayed > 0 ? [{ team: t, rates: rates(t.stats) }] : []
  );
  const own = entries.find((e) => e.team.id === teamId);
  const upcoming = matches.data?.predictions.filter((m) => [m.fixture.homeTeam.id, m.fixture.awayTeam.id].includes(teamId)) ?? [];
  const attackRank = own ? entries.filter((e) => e.rates.scored > own.rates.scored).length + 1 : 0;
  const defenseRank = own ? entries.filter((e) => e.rates.conceded < own.rates.conceded).length + 1 : 0;

  return (
    <>
      <header className="mb-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex items-center gap-4">
          <TeamBadge team={team} size={68} />
          <div>
            <h2 className="ancha text-[1.750rem] leading-tight [overflow-wrap:anywhere] sm:text-4xl">{team.name}</h2>
            <a href={listing} className="text-suave underline underline-offset-4 hover:text-tinta">Equipos de {league.name}</a>
          </div>
        </div>
        <a
          href={href({ screen: "simulador", league: slug, home: teamId })}
          className="flex h-12 items-center rounded-md bg-tinta px-6 font-semibold text-panel transition-opacity hover:opacity-85"
        >
          Simular un partido
        </a>
      </header>

      {standings.data && <Season data={standings.data} teamId={teamId} league={slug} />}

      {!own && <p className="mb-8 text-suave">Todavía no hay estadísticas de este equipo. El modelo usa el promedio de la competición.</p>}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-10 lg:grid-cols-2">
        {own && (
          <section>
            <h3 className="text-lg font-bold">Goles por partido</h3>
            <p className="mt-1 text-[15px] text-suave">La marca vertical es el promedio de la competición.</p>
            <Comparison entries={entries} own={own} />
            <div className="mt-6 flex items-center justify-between gap-4">
              <span>Últimos 5, el más reciente a la derecha</span>
              <FormBadges form={team.stats?.form ?? []} />
            </div>
          </section>
        )}
        {own && (
          <section>
            <h3 className="text-lg font-bold">
              {attackRank}.º en ataque y {defenseRank}.º en defensa entre {entries.length}
            </h3>
            <TeamMap entries={entries} selected={teamId} league={slug} />
          </section>
        )}
      </div>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2">
      <section>
        <h3 className="mb-2 text-lg font-bold">Próximo partido</h3>
        {matches.data && upcoming.length === 0 && <p className="text-suave">No tiene partidos programados.</p>}
        {matches.error && <p className="text-suave">No se pudo cargar el próximo partido.</p>}
        {upcoming.map((m) => (
          <div key={m.fixture.id} className="border-b border-linea">
            <MatchRow
              match={m}
              showDay
              onSelect={() => navigate({ screen: "competicion", league: slug, tab: "partidos", match: m.fixture.id })}
            />
          </div>
        ))}
      </section>
      {scorers.data && <TeamScorers players={scorers.data.players.filter((p) => p.team.id === teamId && p.goals > 0)} />}
      </div>
      <p className="mt-8"><SourceBadge source={teams.data.source} historicalMatchesUsed={teams.data.historicalMatchesUsed} resultsUntil={teams.data.resultsUntil} /></p>
    </>
  );
}

/** Cómo viene en la tabla y cómo puede terminar. */
function Season({ data, teamId, league }: { data: Standings; teamId: number; league: string }) {
  const row = data.rows.find((r) => r.team.id === teamId);
  if (!row || row.played === 0) return null;
  const figures = [
    { label: `Puesto entre ${data.rows.length}`, value: `${row.position}.º` },
    { label: `Puntos en ${row.played} ${row.played === 1 ? "partido" : "partidos"}`, value: String(row.points) },
    ...(row.chances ?? []).map((p, i) => ({ label: data.zones[i].label, value: formatChance(p) })),
  ];
  return (
    <section aria-label="En la tabla" className="mb-10 rounded-lg bg-panel p-4 sm:p-6">
      <dl className="cifras flex flex-wrap gap-x-10 gap-y-5">
        {figures.map((f) => (
          <div key={f.label} className="flex min-w-24 flex-col-reverse justify-end">
            <dt className="text-sm text-suave">{f.label}</dt>
            <dd className="ancha text-2xl leading-tight">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-suave">
        {row.chances && "Los porcentajes salen de jugar 5.000 veces lo que falta de la temporada. "}
        <a href={href({ screen: "competicion", league, tab: "tabla" })} className="underline underline-offset-4 hover:text-tinta">
          Ver la tabla completa
        </a>
      </p>
    </section>
  );
}

function TeamScorers({ players }: { players: Scorer[] }) {
  if (players.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 text-lg font-bold">Goleadores</h3>
      <ul className="cifras">
        {players.slice(0, 5).map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-4 border-b border-linea py-2.5">
            <span>
              <span className="font-semibold">{p.name}</span>
              {p.penalties && <span className="text-sm text-suave">, patea los penales</span>}
            </span>
            <span className="shrink-0">
              <strong>{p.goals}</strong> {p.goals === 1 ? "gol" : "goles"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Comparison({ entries, own }: { entries: Entry[]; own: Entry }) {
  const keys = ["homeFor", "homeAgainst", "awayFor", "awayAgainst"] as const;
  const max = Math.max(...entries.flatMap((e) => keys.map((k) => e.rates[k])));
  const groups = [
    { title: "De local", color: "bg-local", rows: [["Anota", "homeFor"], ["Recibe", "homeAgainst"]] as const },
    { title: "De visitante", color: "bg-visita", rows: [["Anota", "awayFor"], ["Recibe", "awayAgainst"]] as const },
  ];
  return (
    <div className="mt-4 space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <h4 className="font-semibold">{g.title}</h4>
          {g.rows.map(([label, key]) => {
            const value = own.rates[key];
            const average = mean(entries, key);
            return (
              <div key={key} className="cifras mt-2 grid grid-cols-[4rem_minmax(0,1fr)_3rem] items-center gap-3">
                <span className="text-[15px] text-suave">{label}</span>
                <span className="relative h-3 bg-linea" title={`${formatDecimal(value)}; promedio ${formatDecimal(average)}`}>
                  <span className={`barra absolute inset-y-0 left-0 rounded-r ${g.color}`} style={{ width: `${(value / max) * 100}%` }} />
                  <span className="absolute -inset-y-1 w-[3px] bg-tinta ring-1 ring-fondo" style={{ left: `${(average / max) * 100}%` }} />
                </span>
                <span className="text-right font-bold">{formatDecimal(value)}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Ataque contra defensa de todos los equipos. Arriba a la derecha: anota mucho y recibe poco. */
function TeamMap({ entries, selected, league }: { entries: Entry[]; selected: number; league: string }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const range = (key: "scored" | "conceded") => {
    const values = entries.map((e) => e.rates[key]);
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    return (v: number) => 7 + ((v - min) / span) * 86;
  };
  const x = range("scored");
  const y = range("conceded");
  const shown = entries.find((e) => e.team.id === (hovered ?? selected))!;

  return (
    <div className="mt-3">
      <p className="cifras min-h-12 text-[15px] text-suave" aria-live="polite">
        <strong className="text-tinta">{shown.team.name}</strong> anota {formatDecimal(shown.rates.scored)} y recibe{" "}
        {formatDecimal(shown.rates.conceded)} por partido.
      </p>
      <div className="relative mt-1 h-72 rounded-lg bg-panel" onMouseLeave={() => setHovered(null)}>
        <span className="absolute inset-y-0 w-px bg-linea" style={{ left: `${x(mean(entries, "scored"))}%` }} aria-hidden />
        <span className="absolute inset-x-0 h-px bg-linea" style={{ top: `${y(mean(entries, "conceded"))}%` }} aria-hidden />
        {entries.map((e) => {
          const on = e.team.id === selected;
          return (
            <a
              key={e.team.id}
              href={href({ screen: "equipo", league, team: e.team.id })}
              aria-label={`${e.team.name}: anota ${formatDecimal(e.rates.scored)}, recibe ${formatDecimal(e.rates.conceded)}`}
              onMouseEnter={() => setHovered(e.team.id)}
              onFocus={() => setHovered(e.team.id)}
              onBlur={() => setHovered(null)}
              className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${on ? "z-10" : ""}`}
              style={{ left: `${x(e.rates.scored)}%`, top: `${y(e.rates.conceded)}%` }}
            >
              <span
                className={`rounded-full ring-2 ring-panel transition-all duration-300 ${
                  on ? "h-5 w-5 bg-tinta" : hovered === e.team.id ? "h-4 w-4 bg-tinta" : "h-3 w-3 bg-suave/60"
                }`}
              />
            </a>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between gap-4 text-sm text-suave">
        <span>Más arriba, recibe menos goles</span>
        <span className="text-right">Más a la derecha, anota más</span>
      </div>
    </div>
  );
}
