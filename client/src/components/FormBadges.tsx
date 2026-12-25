import { MatchResult } from "../types";

const RESULTS: Record<MatchResult, { letter: string; word: string; style: string }> = {
  W: { letter: "G", word: "ganó", style: "bg-tinta text-panel" },
  D: { letter: "E", word: "empató", style: "bg-linea text-tinta" },
  L: { letter: "P", word: "perdió", style: "text-suave ring-1 ring-inset ring-linea" },
};

export default function FormBadges({ form }: { form: MatchResult[] }) {
  if (form.length === 0) return <span className="text-sm text-suave">Sin datos</span>;
  return (
    <span
      className="inline-flex gap-0.5 lg:gap-1"
      role="img"
      aria-label={`Últimos partidos, del más viejo al más reciente: ${form.map((r) => RESULTS[r].word).join(", ")}`}
    >
      {form.map((result, idx) => (
        <span
          key={idx}
          className={`flex h-[18px] w-[18px] items-center justify-center rounded-sm text-[11px] font-bold lg:h-5 lg:w-5 lg:text-xs ${RESULTS[result].style}`}
        >
          {RESULTS[result].letter}
        </span>
      ))}
    </span>
  );
}
