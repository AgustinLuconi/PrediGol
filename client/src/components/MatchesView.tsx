import { useEffect, useState } from "react";
import { MatchPrediction } from "../types";
import { useMediaQuery } from "../hooks/useMediaQuery";
import MatchAnalysis from "./MatchAnalysis";
import MatchList from "./MatchList";

/** Lista a la izquierda y análisis a la derecha; en pantallas chicas, el análisis se abre en la lista. */
export default function MatchesView({ matches, initial }: { matches: MatchPrediction[]; initial?: number }) {
  const wide = useMediaQuery("(min-width: 1024px)");
  const [selectedId, setSelectedId] = useState<number | null>(initial ?? matches[0]?.fixture.id ?? null);
  const [tapped, setTapped] = useState(initial !== undefined);

  // Al cerrar el análisis anterior la lista se corre: mantener a la vista el partido tocado.
  useEffect(() => {
    if (wide || !tapped || selectedId === null) return;
    document.querySelector(`[data-match="${selectedId}"]`)?.scrollIntoView({ block: "start" });
  }, [selectedId, wide, tapped]);

  if (matches.length === 0) {
    return (
      <p className="max-w-prose py-10 text-suave">
        No hay partidos programados en esta competición. Mirá cómo le fue al modelo en Resultados, o las estadísticas en Equipos.
      </p>
    );
  }

  const select = (id: number) => {
    setTapped(true);
    setSelectedId(!wide && id === selectedId ? null : id);
  };
  const selected = matches.find((m) => m.fixture.id === selectedId) ?? matches[0];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <MatchList
        matches={matches}
        selectedId={wide ? selected.fixture.id : selectedId}
        onSelect={select}
        renderInline={wide ? undefined : (match) => <MatchAnalysis match={match} />}
      />
      {wide && (
        <div className="sin-barra sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-lg">
          <MatchAnalysis match={selected} />
        </div>
      )}
    </div>
  );
}
