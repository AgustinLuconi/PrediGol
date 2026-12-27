import { useMemo, useState } from "react";
import OutcomeBands from "../components/OutcomeBands";
import ScoreMatrix from "../components/ScoreMatrix";
import ScreenTitle from "../components/ScreenTitle";
import { href } from "../hooks/useRoute";
import { formatDecimal } from "../utils/format";
import { Outcome, buildScoreMatrix, mostLikelyScore, outcomeProbabilities } from "../utils/scoreMatrix";

const STEPS = [
  {
    title: "Mide a cada equipo",
    text: "Mira cuántos goles anota y recibe, y contra quién: hacerle tres a la mejor defensa vale más que hacérselos a la peor. Usa la temporada actual y la anterior, y los partidos recientes pesan más. En la Premier también cuenta la calidad de las ocasiones que crea, no solo los goles. En la Champions, lo que cada equipo hizo en su liga, según el nivel de esa liga.",
  },
  {
    title: "Estima los goles del partido",
    text: "Cruza el ataque de uno con la defensa del otro y suma la ventaja de jugar de local.",
  },
  {
    title: "Calcula cada marcador",
    text: "Con los goles esperados, la distribución de Poisson da la probabilidad de cada marcador, desde 0-0 hasta 8-8.",
  },
  {
    title: "Suma los marcadores",
    text: "Los de abajo de la diagonal son victorias del local, la diagonal son empates y los de arriba, victorias de la visita.",
  },
];

export default function ModelScreen() {
  const [home, setHome] = useState(1.6);
  const [away, setAway] = useState(1.1);
  const [active, setActive] = useState<Outcome | null>(null);
  const { prediction, probabilities } = useMemo(() => {
    const matrix = buildScoreMatrix(home, away);
    return {
      probabilities: outcomeProbabilities(matrix),
      prediction: {
        homeTeam: "local",
        awayTeam: "visita",
        homeExpectedGoals: home,
        awayExpectedGoals: away,
        mostLikelyScore: mostLikelyScore(matrix),
      },
    };
  }, [home, away]);

  return (
    <>
      <ScreenTitle detail="De los goles de cada equipo a una probabilidad, en cuatro pasos.">Cómo funciona</ScreenTitle>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.100fr)] lg:items-start">
        <div>
          <ol className="space-y-7">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[2.500rem_minmax(0,1fr)]">
                <span className="ancha text-3xl leading-none" aria-hidden>{i + 1}</span>
                <div>
                  <h3 className="text-lg font-bold leading-tight">{s.title}</h3>
                  <p className="mt-1.5 max-w-prose text-suave">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-10 border-t border-linea pt-6">
            <h3 className="text-lg font-bold">Lo que no tiene en cuenta</h3>
            <p className="mt-1.5 max-w-prose text-suave">
              Lesiones, suspensiones, cambios de técnico, clima ni la importancia del partido. Si hay pocos partidos
              cargados, el análisis avisa que la confianza es baja.
            </p>
            <h3 className="mt-6 text-lg font-bold">Cuánto acierta</h3>
            <p className="mt-1.5 max-w-prose text-suave">
              En 4.149 partidos de cinco ligas europeas que no se usaron para ajustarlo, acertó el 53%. Elegir siempre al
              local habría acertado el 44%. El fútbol tiene mucho azar: ningún modelo acierta siempre.
            </p>
            <p className="mt-3 max-w-prose text-suave">
              Cada competición con datos reales tiene una sección Resultados, que repasa los partidos jugados y compara
              lo que decía el modelo con lo que pasó.{" "}
              <a
                href={href({ screen: "competicion", league: "premier-league", tab: "resultados" })}
                className="font-semibold text-tinta underline underline-offset-4"
              >
                Ver los de Premier League
              </a>
            </p>
          </div>
        </div>

        <section aria-label="Probá el modelo" className="overflow-hidden rounded-lg bg-panel lg:sticky lg:top-20">
          <div className="space-y-4 p-4 sm:p-6">
            <h3 className="text-lg font-bold">Probá con otros goles esperados</h3>
            <Slider id="goles-local" label="Local" value={home} onChange={setHome} color="rgb(var(--local))" />
            <Slider id="goles-visita" label="Visita" value={away} onChange={setAway} color="rgb(var(--visita))" />
          </div>
          <OutcomeBands probabilities={probabilities} active={active} onActive={setActive} />
          <div className="p-4 pt-6 sm:p-6">
            <ScoreMatrix prediction={prediction} highlight={active} />
          </div>
        </section>
      </div>
    </>
  );
}

interface SliderProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  color: string;
}

function Slider({ id, label, value, onChange, color }: SliderProps) {
  return (
    <div className="grid grid-cols-[4rem_minmax(0,1fr)_3rem] items-center gap-3">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={0.2}
        max={4}
        step={0.1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-full cursor-pointer"
        style={{ accentColor: color }}
      />
      <output htmlFor={id} className="ancha cifras text-right text-xl">{formatDecimal(value, 1)}</output>
    </div>
  );
}
