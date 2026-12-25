export default function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-linea bg-panel p-6">
      <p className="text-lg font-semibold">No se pudieron cargar los datos</p>
      <p className="mt-1 max-w-prose text-suave">{message}. Revisá que el servidor esté corriendo y probá de nuevo.</p>
      <button
        onClick={onRetry}
        className="mt-4 h-11 rounded-md bg-tinta px-5 font-semibold text-panel transition-opacity hover:opacity-85"
      >
        Reintentar
      </button>
    </div>
  );
}
