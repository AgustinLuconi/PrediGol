export default function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-rose-900 bg-rose-950/50 p-6 text-center text-rose-200">
      <span>⚠️ {message}</span>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-lg border border-rose-800 px-3 py-1.5 text-sm font-medium hover:bg-rose-900/50"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
