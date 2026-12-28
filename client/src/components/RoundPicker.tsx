import { Round } from "../api/groups";
import { formatLongDay } from "../utils/format";

export const points = (n: number) => `${n} ${n === 1 ? "punto" : "puntos"}`;

/** "del 22 al 28 de diciembre" o "del 29 de diciembre al 4 de enero". */
export function roundDays({ from, to }: Round): string {
  const sameMonth = new Date(from).getMonth() === new Date(to).getMonth();
  return `del ${sameMonth ? new Date(from).getDate() : formatLongDay(from)} al ${formatLongDay(to)}`;
}

/** "Ganó Ana con 7 puntos" o "Ganaron Ana y Beto con 7 puntos". */
export function winnersText({ winners, rows }: Round): string {
  const won = rows.filter((r) => winners.includes(r.id as number));
  const names = won.map((r) => r.name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}` : names[0];
  return `${names.length > 1 ? "Ganaron" : "Ganó"} ${list} con ${points(won[0].points)}`;
}

const arrow = "flex h-11 w-11 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-linea transition-colors enabled:hover:bg-linea disabled:opacity-35";

/** Recorre las fechas y cuenta quién ganó cada una. */
export default function RoundPicker({ rounds, round, onChange }: { rounds: Round[]; round: Round; onChange: (round: Round) => void }) {
  const index = rounds.indexOf(round);
  const older = rounds[index + 1];
  const newer = rounds[index - 1];
  return (
    <div className="mt-3 flex items-center gap-3 rounded-lg bg-panel p-4">
      <button disabled={!older} onClick={() => onChange(older)} aria-label="Fecha anterior" className={arrow}>
        <Chevron />
      </button>
      <div aria-live="polite" className="min-w-0 flex-1 text-center">
        <p className="text-sm text-suave">Fecha {roundDays(round)}</p>
        <p key={round.from} className="desplegar mt-0.5 text-lg font-bold leading-snug [overflow-wrap:anywhere] [text-wrap:balance]">
          {round.winners.length > 0
            ? winnersText(round)
            : round.closed
              ? "Fecha terminada"
              : `En juego: ${round.finished} de ${round.matches} partidos`}
        </p>
      </div>
      <button disabled={!newer} onClick={() => onChange(newer)} aria-label="Fecha siguiente" className={`${arrow} rotate-180`}>
        <Chevron />
      </button>
    </div>
  );
}

const Chevron = () => (
  <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12.5 4.5 7 10l5.5 5.5" />
  </svg>
);
