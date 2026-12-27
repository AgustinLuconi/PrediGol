import { getPreview } from "../api/client";
import { useAsync } from "../hooks/useAsync";
import { Absence, Fixture, Scorer } from "../types";
import { formatLongDay } from "../utils/format";

/** Por qué el modelo ve así el partido, en palabras. */
export default function MatchPreview({ fixture }: { fixture: Fixture }) {
  const { data, error, retry } = useAsync(`previa:${fixture.leagueSlug}:${fixture.id}`, () =>
    getPreview(fixture.leagueSlug, fixture.id)
  );

  if (error) {
    return (
      <p className="text-suave">
        No se pudo cargar la previa.{" "}
        <button onClick={retry} className="font-semibold text-tinta underline underline-offset-4">
          Reintentar
        </button>
      </p>
    );
  }
  if (!data) {
    return (
      <div aria-busy="true" aria-label="Cargando la previa" className="space-y-3">
        <div className="esqueleto h-7 w-3/5 rounded" />
        <div className="esqueleto h-40 rounded" />
      </div>
    );
  }
  const { headline, summary, points, meetings, absences, scorers } = data;
  return (
    <section aria-label="Previa">
      <h3 className="ancha text-xl leading-tight">{headline}</h3>
      <p className="mt-2 max-w-prose">{summary}</p>
      <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {points.map(({ title, items }) => (
          <div key={title}>
            <h4 className="font-bold">{title}</h4>
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-[15px] marker:text-suave">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
        {(scorers?.home || scorers?.away) && (
          <div>
            <h4 className="font-bold">Goleadores</h4>
            <ul className="mt-1.5 space-y-1.5 text-[15px]">
              {scorers.home && <TopScorer scorer={scorers.home} absences={absences?.home} />}
              {scorers.away && <TopScorer scorer={scorers.away} absences={absences?.away} />}
            </ul>
          </div>
        )}
        {absences && (
          <div>
            <h4 className="font-bold">Bajas y dudas</h4>
            {absences.home.length + absences.away.length === 0 ? (
              <p className="mt-1.5 text-[15px] text-suave">No hay titulares habituales ausentes en el último parte.</p>
            ) : (
              <>
                <Absences team={fixture.homeTeam.name} absences={absences.home} />
                <Absences team={fixture.awayTeam.name} absences={absences.away} />
                <p className="mt-2 text-sm text-suave">No cambian las probabilidades: el modelo no las tiene en cuenta.</p>
              </>
            )}
          </div>
        )}
        {meetings.length > 0 && (
          <div>
            <h4 className="font-bold">Últimos cruces</h4>
            <ul className="mt-1.5 space-y-1.5 text-[15px]">
              {meetings.map((m) => (
                <li key={m.id}>
                  {m.homeTeam.name} <strong className="cifras whitespace-nowrap">{m.homeGoals}-{m.awayGoals}</strong> {m.awayTeam.name}
                  <span className="block text-sm text-suave">{formatLongDay(m.date)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

function TopScorer({ scorer: { name, team, goals, penalties }, absences = [] }: { scorer: Scorer; absences?: Absence[] }) {
  const absence = absences.find((a) => a.name === name);
  return (
    <li>
      <span className="font-semibold">{name}</span>, {goals} {goals === 1 ? "gol" : "goles"}
      {absence && (absence.chance === undefined ? " (no jugaría)" : " (en duda)")}
      <span className="block text-sm text-suave">
        {team.name}
        {penalties && ", patea los penales"}
      </span>
    </li>
  );
}

function Absences({ team, absences }: { team: string; absences: Absence[] }) {
  if (absences.length === 0) return null;
  return (
    <div className="mt-1.5 text-[15px]">
      <p className="text-sm text-suave">{team}</p>
      <ul className="space-y-1">
        {absences.map((a) => (
          <li key={a.name}>
            <span className="font-semibold">{a.name}</span>, {a.reason}
            {a.chance !== undefined && ` (${a.chance}% de que juegue)`}
            {a.goals >= 3 && `, ${a.goals} goles en la temporada`}
          </li>
        ))}
      </ul>
    </div>
  );
}
