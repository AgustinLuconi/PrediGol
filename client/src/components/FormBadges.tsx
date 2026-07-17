import { MatchResult } from "../types";

const STYLES: Record<MatchResult, string> = {
  W: "bg-pitch-500/80 text-white",
  D: "bg-slate-500/80 text-white",
  L: "bg-rose-500/80 text-white",
};

export default function FormBadges({ form }: { form: MatchResult[] }) {
  if (form.length === 0) {
    return <span className="text-xs text-slate-500">Sin datos de forma</span>;
  }
  return (
    <div className="flex gap-1">
      {form.map((result, idx) => (
        <span
          key={idx}
          className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${STYLES[result]}`}
        >
          {result}
        </span>
      ))}
    </div>
  );
}
