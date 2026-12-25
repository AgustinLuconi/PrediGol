import { CSSProperties } from "react";
import { PredictionResult } from "../types";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import { formatPercent } from "../utils/format";
import { Outcome } from "../utils/scoreMatrix";

interface Props {
  probabilities: PredictionResult["probabilities"];
  active?: Outcome | null;
  /** Si está, cada franja se puede señalar para resaltar sus marcadores. */
  onActive?: (outcome: Outcome | null) => void;
}

/** Tres franjas cuyo ancho es la probabilidad de cada resultado. */
export default function OutcomeBands({ probabilities: p, active = null, onActive }: Props) {
  const shared = { active, onActive };
  return (
    <div className="flex text-white" onMouseLeave={() => onActive?.(null)}>
      <Band outcome="local" value={p.homeWin} label="Gana local" color="bg-local" {...shared} />
      <Band outcome="empate" value={p.draw} label="Empate" color="bg-empate" {...shared} />
      <Band outcome="visita" value={p.awayWin} label="Gana visita" color="bg-visita" {...shared} />
    </div>
  );
}

interface BandProps extends Pick<Props, "active" | "onActive"> {
  outcome: Outcome;
  value: number;
  label: string;
  color: string;
}

function Band({ outcome, value, label, color, active, onActive }: BandProps) {
  const shown = useAnimatedNumber(value);
  const className = `franja flex h-28 flex-col justify-between overflow-hidden p-3 text-left ${color} ${
    active && active !== outcome ? "opacity-60" : ""
  }`;
  const style = { "--p": value * 100 } as CSSProperties;
  const content = (
    <>
      <span className="text-sm font-medium leading-tight">{label}</span>
      <span className="ancha cifras text-[1.7rem] leading-none sm:text-4xl">{formatPercent(shown)}</span>
    </>
  );
  if (!onActive) return <div className={className} style={style}>{content}</div>;
  return (
    <button
      onMouseEnter={() => onActive(outcome)}
      onFocus={() => onActive(outcome)}
      onBlur={() => onActive(null)}
      onClick={() => onActive(outcome)}
      aria-label={`${label}: ${formatPercent(value)}. Resaltar sus marcadores`}
      className={`${className} focus-visible:-outline-offset-4 focus-visible:outline-white`}
      style={style}
    >
      {content}
    </button>
  );
}
