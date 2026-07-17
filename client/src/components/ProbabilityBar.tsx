import { formatPercent } from "../utils/format";

interface Props {
  homeWin: number;
  draw: number;
  awayWin: number;
  homeLabel: string;
  awayLabel: string;
}

export default function ProbabilityBar({ homeWin, draw, awayWin, homeLabel, awayLabel }: Props) {
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div className="bg-pitch-400" style={{ width: `${homeWin * 100}%` }} title={`${homeLabel}: ${formatPercent(homeWin)}`} />
        <div className="bg-slate-500" style={{ width: `${draw * 100}%` }} title={`Empate: ${formatPercent(draw)}`} />
        <div className="bg-amber-400" style={{ width: `${awayWin * 100}%` }} title={`${awayLabel}: ${formatPercent(awayWin)}`} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-slate-400">
        <span className="text-pitch-300">{formatPercent(homeWin)}</span>
        <span>{formatPercent(draw)}</span>
        <span className="text-amber-300">{formatPercent(awayWin)}</span>
      </div>
    </div>
  );
}
