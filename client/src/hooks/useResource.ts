import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/groups";

/** Carga algo que cambia seguido (sin caché) y permite volver a pedirlo sin parpadeo. */
export function useResource<T>(key: string | null, load: () => Promise<T>) {
  const loader = useRef(load);
  loader.current = load;
  const [state, setState] = useState<{ key: string | null; data: T | null; error: ApiError | null }>({
    key: null,
    data: null,
    error: null,
  });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (key === null) return;
    const turn = ++latest.current;
    try {
      const data = await loader.current();
      if (turn === latest.current) setState({ key, data, error: null });
    } catch (err) {
      if (turn === latest.current) {
        setState((s) => ({ key, data: s.key === key ? s.data : null, error: err as ApiError }));
      }
    }
  }, [key]);

  useEffect(() => {
    void reload();
    return () => {
      latest.current++;
    };
  }, [reload]);

  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, reload };
}
