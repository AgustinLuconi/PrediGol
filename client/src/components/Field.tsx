import { InputHTMLAttributes, ReactNode, useState } from "react";

export const primaryButton =
  "h-12 rounded-md bg-tinta px-6 font-semibold text-panel transition-opacity hover:opacity-85 disabled:opacity-50";
export const secondaryButton =
  "inline-flex h-11 items-center justify-center rounded-md px-4 font-semibold ring-1 ring-inset ring-linea transition-colors hover:bg-panel";

export function TextField({ label, hint, ...input }: { label: string; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      {hint && <span className="block text-sm text-suave">{hint}</span>}
      <input
        {...input}
        className="mt-1.5 h-12 w-full rounded-md border border-linea bg-panel px-3 text-base placeholder:text-suave"
      />
    </label>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="font-semibold text-visita-texto">
      {children}
    </p>
  ) : null;
}

/** Copia y lo confirma en el mismo botón; si el navegador no deja, muestra el texto para copiarlo a mano. */
export function CopyButton({ text, label, className = secondaryButton }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"listo" | "copiado" | "manual">("listo");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copiado");
      setTimeout(() => setState("listo"), 2500);
    } catch {
      setState("manual");
    }
  };
  if (state === "manual") {
    return (
      <input
        readOnly
        value={text}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        className="h-11 w-full rounded-md border border-linea bg-panel px-3 text-base"
      />
    );
  }
  return (
    <button type="button" onClick={copy} aria-live="polite" className={className}>
      {state === "copiado" ? "Copiado" : label}
    </button>
  );
}
