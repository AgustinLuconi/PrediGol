import { RefObject, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "./useMediaQuery";

/**
 * Anima los elementos `[data-flip]` del contenedor desde su posición anterior
 * cuando cambia `orderKey` (p. ej. al reordenar una lista).
 */
export function useFlip(container: RefObject<HTMLElement>, orderKey: string) {
  const positions = useRef(new Map<string, number>());
  const lastKey = useRef(orderKey);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const base = root.getBoundingClientRect().top;
    const animate = lastKey.current !== orderKey && !prefersReducedMotion();
    lastKey.current = orderKey;
    const next = new Map<string, number>();

    root.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const id = el.dataset.flip!;
      const top = el.getBoundingClientRect().top - base;
      const prev = positions.current.get(id);
      next.set(id, top);
      if (animate && prev !== undefined && prev !== top) {
        el.animate([{ transform: `translateY(${prev - top}px)` }, { transform: "none" }], {
          duration: 450,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      }
    });
    positions.current = next;
  });
}
