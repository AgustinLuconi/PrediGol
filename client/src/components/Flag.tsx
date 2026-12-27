import { ReactNode } from "react";

const vertical = (a: string, b: string, c: string) => (
  <>
    <path fill={a} d="M0 0h8v16H0z" />
    <path fill={b} d="M8 0h8v16H8z" />
    <path fill={c} d="M16 0h8v16h-8z" />
  </>
);

const cup = (d: string) => (
  <>
    <path className="fill-tinta" d="M0 0h24v16H0z" />
    <path className="fill-panel" d={d} />
  </>
);

const ENGLAND = (
  <>
    <path fill="#fff" d="M0 0h24v16H0z" />
    <path fill="#ce1124" d="M10.5 0h3v16h-3zM0 6.5h24v3H0z" />
  </>
);

/** Dibujadas en SVG porque los emojis de bandera no se ven en Windows. */
const FLAGS: Record<string, ReactNode> = {
  "premier-league": ENGLAND,
  championship: ENGLAND,
  eredivisie: (
    <>
      <path fill="#ae1c28" d="M0 0h24v5.34H0z" />
      <path fill="#fff" d="M0 5.33h24v5.34H0z" />
      <path fill="#21468b" d="M0 10.66h24V16H0z" />
    </>
  ),
  "primeira-liga": (
    <>
      <path fill="#060" d="M0 0h9.600v16H0z" />
      <path fill="#d00" d="M9.600 0H24v16H9.600z" />
      <circle fill="#ffe000" cx="9.600" cy="8" r="2.800" />
    </>
  ),
  "la-liga": (
    <>
      <path fill="#aa151b" d="M0 0h24v16H0z" />
      <path fill="#f1bf00" d="M0 4h24v8H0z" />
    </>
  ),
  "serie-a": vertical("#008c45", "#f4f5f0", "#cd212a"),
  bundesliga: (
    <>
      <path fill="#111" d="M0 0h24v5.34H0z" />
      <path fill="#d00" d="M0 5.33h24v5.34H0z" />
      <path fill="#ffce00" d="M0 10.66h24V16H0z" />
    </>
  ),
  "ligue-1": vertical("#000091", "#fff", "#e1000f"),
  "liga-profesional-argentina": (
    <>
      <path fill="#74acdf" d="M0 0h24v16H0z" />
      <path fill="#fff" d="M0 5.33h24v5.34H0z" />
      <circle fill="#f6b40e" cx="12" cy="8" r="1.8" />
    </>
  ),
  brasileirao: (
    <>
      <path fill="#009739" d="M0 0h24v16H0z" />
      <path fill="#fedd00" d="M12 1.8 21.6 8 12 14.2 2.4 8z" />
      <circle fill="#012169" cx="12" cy="8" r="3.2" />
    </>
  ),
  "champions-league": cup("m12 2.6 1.5 3.4 3.7.4-2.8 2.4.8 3.6-3.2-1.9-3.2 1.9.8-3.6-2.8-2.4 3.7-.4z"),
  libertadores: cup("M8 3h8v1h2v2a2.5 2.5 0 0 1-2.6 2.5A4 4 0 0 1 13 10.400V12h2v1.300H9V12h2v-1.600a4 4 0 0 1-2.400-1.900A2.500 2.500 0 0 1 6 6V4h2z"),
  mundial: cup("M12 2.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zm0 1.200c.700 0 1.500 1.500 1.700 3.700h-3.400c.200-2.200 1-3.700 1.700-3.700zm-1.700 4.900h3.400c-.200 2.200-1 3.700-1.700 3.700s-1.500-1.500-1.700-3.700z"),
};

export default function Flag({ slug, className = "h-4 w-6" }: { slug: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={`shrink-0 rounded-[2px] ring-1 ring-tinta/15 ${className}`} aria-hidden>
      {FLAGS[slug] ?? cup("M8 4h8v8H8z")}
    </svg>
  );
}
