import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./useMediaQuery";

/** Interpola hacia `target` cuando cambia, para que se note qué cifra se movió. */
export function useAnimatedNumber(target: number, duration = 600): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      current.current = t === 1 ? target : from + (target - from) * (1 - Math.pow(1 - t, 4));
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}
