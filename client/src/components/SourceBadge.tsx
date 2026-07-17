import { DataSource } from "../types";

export default function SourceBadge({ source }: { source: DataSource }) {
  if (source === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-pitch-500/15 px-2.5 py-1 text-xs font-medium text-pitch-300">
        <span className="h-1.5 w-1.5 rounded-full bg-pitch-400" />
        Datos en vivo
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      Modo demo (datos de ejemplo)
    </span>
  );
}
