import { useEffect, useRef } from "react";
import { LeagueConfig, LeagueTier } from "../types";
import Flag from "./Flag";

const TIERS: { tier: LeagueTier; label: string }[] = [
  { tier: "liga", label: "Ligas nacionales" },
  { tier: "copa", label: "Copas internacionales" },
  { tier: "seleccion", label: "Selecciones" },
];

interface Props {
  leagues: LeagueConfig[];
  selected: string;
  hrefFor: (slug: string) => string;
}

/** Lista vertical agrupada en pantallas anchas; tira deslizable en el resto. */
export default function LeagueNav({ leagues, selected, hrefFor }: Props) {
  const nav = useRef<HTMLElement>(null);

  // En la tira horizontal, centra la competición elegida.
  useEffect(() => {
    const strip = nav.current;
    const active = strip?.querySelector<HTMLElement>("[aria-current]");
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2, behavior: "smooth" });
  }, [selected]);

  return (
    <nav
      ref={nav}
      aria-label="Competiciones"
      className="sin-barra relative flex gap-1 overflow-x-auto px-4 py-2 sm:px-6 xl:sticky xl:top-20 xl:block xl:space-y-7 xl:overflow-visible xl:p-0"
    >
      {TIERS.map(({ tier, label }) => {
        const items = leagues.filter((l) => l.tier === tier);
        if (items.length === 0) return null;
        return (
          <div key={tier} className="flex shrink-0 gap-1 xl:block xl:space-y-0.5">
            <h2 className="hidden px-3 pb-1.5 text-sm text-suave xl:block">{label}</h2>
            {items.map((league) => {
              const active = league.slug === selected;
              return (
                <a
                  key={league.slug}
                  href={hrefFor(league.slug)}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-3 text-[15px] font-medium transition-colors xl:h-10 xl:w-full ${
                    active ? "bg-tinta text-panel" : "hover:bg-linea/60"
                  }`}
                >
                  <Flag slug={league.slug} />
                  {league.name}
                </a>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
