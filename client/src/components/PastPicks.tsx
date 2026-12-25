import { getResults } from "../api/client";
import { SavedPick, usePicks } from "../hooks/storage";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { useAsync } from "../hooks/useAsync";
import { formatShortDay } from "../utils/format";
import { Outcome, outcomeOf } from "../utils/scoreMatrix";

const LETTER: Record<Outcome, string> = { local: "L", empate: "E", visita: "V" };
const COLOR: Record<Outcome, string> = { local: "bg-local", empate: "bg-empate", visita: "bg-visita" };

/** Puntaje de los pronósticos cuyos partidos ya pasaron: un punto por acierto, como en el Prode. */
export default function PastPicks({ league, upcoming }: { league: string; upcoming: number[] }) {
  const past = Object.entries(usePicks())
    .filter(
      ([id, pick]) =>
        pick.league === league && pick.date && !upcoming.includes(Number(id)) && Date.parse(pick.date) < Date.now()
    )
    .sort(([, a], [, b]) => b.date!.localeCompare(a.date!));
  const ids = past.map(([id]) => id);
  const { data, error } = useAsync(ids.length ? `results:${league}:${ids.join(",")}` : null, () => getResults(league, ids));

  if (past.length === 0) return null;

  const rows = past.map(([id, pick]) => {
    const result = data?.results.find((r) => r.match.id === Number(id));
    const outcome = result && outcomeOf(result.match.homeGoals, result.match.awayGoals);
    return { id, pick, result, hit: outcome === undefined ? null : outcome === pick.outcome };
  });
  const played = rows.filter((r) => r.hit !== null);
  const judged = played.filter((r) => r.result?.pick);

  return (
    <section aria-label="Tu puntaje" className="mb-10 rounded-lg bg-panel p-4 sm:p-6">
      <Score points={played.filter((r) => r.hit).length} total={played.length} />
      {judged.length > 0 && (
        <p className="mt-2 text-suave">
          En esos partidos el modelo acertó {judged.filter((r) => r.result!.hit).length} de {judged.length}.
        </p>
      )}
      {error && <p className="mt-2 text-suave">No se pudieron cargar los resultados. Probá de nuevo más tarde.</p>}
      <ul className="mt-4">
        {rows.map(({ id, pick, result, hit }) => (
          <Row key={id} pick={pick} hit={hit} score={result && `${result.match.homeGoals}-${result.match.awayGoals}`} />
        ))}
      </ul>
      {played.length < rows.length && !error && (
        <p className="mt-3 text-sm text-suave">Los que no tienen marcador suman cuando la fuente publique el resultado.</p>
      )}
    </section>
  );
}

function Score({ points, total }: { points: number; total: number }) {
  const shown = useAnimatedNumber(points);
  return (
    <h3 className="ancha cifras text-5xl leading-none">
      {Math.round(shown)}
      <span className="text-2xl text-suave">
        {" "}
        {points === 1 ? "punto" : "puntos"} en {total} {total === 1 ? "partido" : "partidos"}
      </span>
    </h3>
  );
}

function Row({ pick, score, hit }: { pick: SavedPick; score?: string; hit: boolean | null }) {
  return (
    <li className="flex items-center gap-3 border-t border-linea py-2.5">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded font-bold text-white ${COLOR[pick.outcome]} ${
          hit === false ? "opacity-40" : ""
        }`}
      >
        {LETTER[pick.outcome]}
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        {pick.home} - {pick.away}
        <span className="cifras block text-sm text-suave">{formatShortDay(pick.date!)}</span>
      </span>
      <span className="text-right">
        <span className="cifras block text-lg font-bold leading-tight">{score ?? "-"}</span>
        <span className="block text-sm text-suave">{hit === null ? "Sin resultado" : hit ? "Acertaste" : "Fallaste"}</span>
      </span>
    </li>
  );
}
