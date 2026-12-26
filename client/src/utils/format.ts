export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function formatDecimal(value: number, digits = 2): string {
  return value.toLocaleString("es-AR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const timeFormatter = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
const dayFormatter = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" });
const shortDayFormatter = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" });

function format(formatter: Intl.DateTimeFormat, iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "A confirmar" : formatter.format(date);
}

export const formatTime = (iso: string) => format(timeFormatter, iso);
export const formatShortDay = (iso: string) => format(shortDayFormatter, iso);

/** Hora del partido, o un aviso si todavía no está confirmada. */
export function kickoffTime({ date, timeTbd }: { date: string; timeTbd?: boolean }): string {
  return timeTbd ? "hora a confirmar" : `${formatTime(date)} h`;
}

export function formatDay(iso: string): string {
  const text = format(dayFormatter, iso);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formEffect(factor: number): string {
  const pct = Math.round((factor - 1) * 100);
  return pct > 0 ? `+${pct}%` : pct < 0 ? `−${Math.abs(pct)}%` : "sin cambio";
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\d]/u.test(w) && !/^(de|del|la|el)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const longDayFormatter = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long" });
export const formatLongDay = (iso: string) => format(longDayFormatter, iso);
const monthFormatter = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" });
export const formatMonth = (iso: string) => format(monthFormatter, iso);
