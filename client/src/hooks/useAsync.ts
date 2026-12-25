import { useCallback, useEffect, useRef, useState } from "react";

/** Lo ya cargado se comparte entre pantallas mientras dure la visita. */
const cache = new Map<string, unknown>();
const pending = new Map<string, Promise<unknown>>();

function fetchOnce<T>(key: string, load: () => Promise<T>): Promise<T> {
  let promise = pending.get(key) as Promise<T> | undefined;
  if (!promise) {
    promise = load()
      .then((data) => {
        cache.set(key, data);
        return data;
      })
      .finally(() => pending.delete(key));
    pending.set(key, promise);
  }
  return promise;
}

interface State<T> {
  key: string | null;
  data: T | null;
  error: string | null;
}

/** Carga datos por clave, guarda lo ya visto en la sesión y permite reintentar. */
export function useAsync<T>(key: string | null, load: () => Promise<T>) {
  const loader = useRef(load);
  loader.current = load;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State<T>>({ key: null, data: null, error: null });

  useEffect(() => {
    if (key === null) return;
    const cached = cache.get(key) as T | undefined;
    if (cached !== undefined) {
      setState({ key, data: cached, error: null });
      return;
    }
    let cancelled = false;
    setState({ key, data: null, error: null });
    fetchOnce(key, loader.current)
      .then((data) => {
        if (!cancelled) setState({ key, data, error: null });
      })
      .catch((err: Error) => {
        if (!cancelled) setState({ key, data: null, error: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // Si la clave acaba de cambiar, lo guardado es de otra competición: no mostrarlo.
  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, retry };
}

/** Carga varias claves a la vez; las que fallan se informan sin frenar al resto. */
export function useAsyncMany<T>(keys: string[], load: (key: string) => Promise<T>) {
  const loader = useRef(load);
  loader.current = load;
  const [attempt, setAttempt] = useState(0);
  const [, refresh] = useState(0);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const joined = keys.join("|");

  useEffect(() => {
    let cancelled = false;
    setFailed({});
    joined
      .split("|")
      .filter((key) => key && !cache.has(key))
      .forEach((key) => {
        fetchOnce(key, () => loader.current(key))
          .then(() => !cancelled && refresh((n) => n + 1))
          .catch((err: Error) => !cancelled && setFailed((f) => ({ ...f, [key]: err.message })));
      });
    return () => {
      cancelled = true;
    };
  }, [joined, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const loaded = keys.filter((k) => cache.has(k)).map((k) => cache.get(k) as T);
  const errors = keys.filter((k) => failed[k]).map((k) => failed[k]);
  return { loaded, errors, loading: loaded.length + errors.length < keys.length, retry };
}
