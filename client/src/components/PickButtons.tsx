import { MatchPrediction } from "../types";
import { setPicks, usePicks } from "../hooks/storage";
import { Outcome } from "../utils/scoreMatrix";

const OPTIONS: { outcome: Outcome; letter: string; label: string; color: string }[] = [
  { outcome: "local", letter: "L", label: "Local", color: "bg-local" },
  { outcome: "empate", letter: "E", label: "Empate", color: "bg-empate" },
  { outcome: "visita", letter: "V", label: "Visita", color: "bg-visita" },
];

/** Casilleros L / E / V, como en la boleta del Prode. Tocar el elegido lo borra. */
export default function PickButtons({ match }: { match: MatchPrediction }) {
  const pick = usePicks()[match.fixture.id]?.outcome;
  const { homeTeam, awayTeam } = match.fixture;
  return (
    <span role="group" aria-label={`Tu pronóstico para ${homeTeam.name} contra ${awayTeam.name}`} className="flex shrink-0 gap-1">
      {OPTIONS.map((o) => {
        const selected = pick === o.outcome;
        return (
          <button
            key={o.outcome}
            aria-pressed={selected}
            aria-label={o.label}
            onClick={() => setPicks([{ match, outcome: selected ? null : o.outcome }])}
            className={`relative h-11 w-11 overflow-hidden rounded text-base font-bold transition-colors duration-200 ${
              selected ? "text-white" : "bg-panel text-suave ring-1 ring-inset ring-linea hover:text-tinta"
            }`}
          >
            <span
              aria-hidden
              className={`absolute inset-0 transition-transform duration-200 ease-out ${o.color} ${selected ? "scale-100" : "scale-0"}`}
            />
            <span className="relative">{o.letter}</span>
          </button>
        );
      })}
    </span>
  );
}
