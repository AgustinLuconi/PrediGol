interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

/** Un "sin datos" (null) se recuerda poco, para volver a probar pronto. */
const NULL_TTL_MS = 2 * 60 * 1000;
const inFlight = new Map<string, Promise<unknown>>();

/** Pedidos simultáneos de la misma clave comparten una sola llamada. */
export async function getOrFetch<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const cached = store.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as T;
  }
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;
  const promise = fetcher()
    .then((value) => {
      store.set(key, { value, expiresAt: Date.now() + (value === null ? Math.min(ttlMs, NULL_TTL_MS) : ttlMs) });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

export function clearCache(): void {
  store.clear();
}
