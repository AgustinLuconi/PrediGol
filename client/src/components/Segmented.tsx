import { useLayoutEffect, useRef, useState } from "react";

interface Props<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** "pestañas": subrayado, cambia de sección. "filtro": fondo suave, ajusta una lista. */
  variant?: "pestañas" | "filtro";
}

/** Selector con una marca que se desliza hasta la opción elegida. */
export default function Segmented<T extends string>({ label, options, value, onChange, variant = "pestañas" }: Props<T>) {
  const tabs = variant === "pestañas";
  const root = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const active = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (active) setMark({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    // El ancho del texto cambia cuando termina de cargar la tipografía.
    document.fonts?.ready.then(measure);
    // Si las opciones no entran a lo ancho, la elegida queda a la vista.
    const strip = el.parentElement;
    const active = el.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && active && strip.scrollWidth > strip.clientWidth) {
      strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2 });
    }
    return () => observer.disconnect();
  }, [value]);

  return (
    <div ref={root} role="group" aria-label={label} className={`relative isolate flex ${tabs ? "gap-4 sm:gap-5" : "w-max"}`}>
      {options.map((option) => (
        <button
          key={option.value}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-11 whitespace-nowrap font-semibold transition-colors ${tabs ? "text-base min-[360px]:text-[17px]" : "px-3.5 text-[15px]"} ${
            option.value === value ? "text-tinta" : "text-suave hover:text-tinta"
          }`}
        >
          {option.label}
        </button>
      ))}
      <span
        aria-hidden
        className={`absolute left-0 -z-10 transition-all duration-300 ease-out ${
          tabs ? "bottom-0 h-[3px] bg-tinta" : "inset-y-1 rounded-md bg-linea"
        }`}
        style={{ width: mark.width, transform: `translateX(${mark.left}px)` }}
      />
    </div>
  );
}
