import { useState } from "react";

export default function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");

  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("predigol-tema", next);
    } catch {
      // Sin almacenamiento disponible: el tema dura lo que dure la visita.
    }
    setDark(!dark);
  };

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Usar tema claro" : "Usar tema oscuro"}
      className="flex h-11 w-11 items-center justify-center rounded-md text-suave transition-colors hover:bg-linea/60 hover:text-tinta"
    >
      <svg
        viewBox="0 0 24 24"
        className={`h-5 w-5 transition-transform duration-500 ${dark ? "rotate-180" : ""}`}
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
      </svg>
    </button>
  );
}
