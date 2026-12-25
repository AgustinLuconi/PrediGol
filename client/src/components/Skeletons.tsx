/** Ocupan el mismo lugar que el contenido final para que nada salte al cargar. */
export function MatchesSkeleton() {
  return (
    <div role="status" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <span className="sr-only">Calculando predicciones</span>
      <div className="space-y-5 pt-16">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <div className="esqueleto h-10 flex-1" />
            <div className="esqueleto h-10 w-36" />
          </div>
        ))}
      </div>
      <div className="esqueleto hidden h-[640px] lg:block" />
    </div>
  );
}

export function TeamsSkeleton() {
  return (
    <div role="status" className="space-y-4 pt-14">
      <span className="sr-only">Cargando equipos</span>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="esqueleto h-10" />
      ))}
    </div>
  );
}
