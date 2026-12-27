import { Score } from "../api/groups";

interface Props {
  home: string;
  away: string;
  value: Score | null;
  onChange: (value: Score) => void;
}

/** Un contador por equipo. El primer toque completa el otro lado con 0. */
export default function ScoreInput({ home, away, value, onChange }: Props) {
  const set = (side: keyof Score, delta: number) => {
    const current = value ?? { home: 0, away: 0 };
    onChange({ ...current, [side]: Math.min(20, Math.max(0, current[side] + delta)) });
  };
  return (
    <div className="space-y-1.5">
      <Line team={home} goals={value?.home ?? null} color="text-local-texto" onStep={(d) => set("home", d)} />
      <Line team={away} goals={value?.away ?? null} color="text-visita-texto" onStep={(d) => set("away", d)} />
    </div>
  );
}

function Line({ team, goals, color, onStep }: { team: string; goals: number | null; color: string; onStep: (delta: number) => void }) {
  const button =
    "h-11 w-11 rounded text-xl font-semibold ring-1 ring-inset ring-linea transition-colors hover:bg-linea/60 active:bg-linea";
  return (
    <div role="group" aria-label={`Goles de ${team}`} className="flex items-center gap-2">
      <span className="min-w-0 flex-1 font-semibold leading-snug">{team}</span>
      <button type="button" onClick={() => onStep(-1)} aria-label={`Un gol menos para ${team}`} className={button}>
        −
      </button>
      <output
        key={goals ?? "vacio"}
        className={`ancha cifras w-9 text-center text-2xl leading-none ${goals === null ? "text-suave" : `gol ${color}`}`}
      >
        {goals ?? "·"}
      </output>
      <button type="button" onClick={() => onStep(1)} aria-label={`Un gol más para ${team}`} className={button}>
        +
      </button>
    </div>
  );
}
