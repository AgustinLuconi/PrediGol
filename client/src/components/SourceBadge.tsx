import { DataSource } from "../types";
import { formatLongDay } from "../utils/format";

interface Props {
  source: DataSource;
  historicalMatchesUsed?: number;
  resultsUntil?: string;
}

function describe({ source, historicalMatchesUsed, resultsUntil }: Props): string {
  if (source === "historical") {
    return typeof historicalMatchesUsed === "number"
      ? `Calculado con ${historicalMatchesUsed.toLocaleString("es-AR")} partidos de varias temporadas`
      : "Calculado con partidos de varias temporadas";
  }
  if (source === "football-data" || source === "openfootball") {
    const site = source === "football-data" ? "football-data.org" : "openfootball";
    return `Datos reales de ${site}${resultsUntil ? `, con resultados hasta el ${formatLongDay(resultsUntil)}` : ""}`;
  }
  if (source === "live") return "Calculado con la tabla actual de la temporada";
  return "Modo demo: equipos reales, estadísticas y cruces de ejemplo";
}

export default function SourceBadge(props: Props) {
  return (
    <span className="inline-flex items-baseline gap-2 text-sm text-suave">
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${props.source === "demo" ? "ring-2 ring-inset ring-suave" : "bg-tinta"}`}
        aria-hidden
      />
      {describe(props)}
    </span>
  );
}
