import { useMemo, useRef, useState } from "react";
import { TeamWithStats } from "../types";
import { formatDecimal } from "../utils/format";
import { useFlip } from "../hooks/useFlip";
import { href } from "../hooks/useRoute";
import FormBadges from "./FormBadges";
import TeamBadge from "./TeamBadge";

type Column = "name" | "played" | "scored" | "conceded" | "diff" | "form";

const COLUMNS: { id: Column; label: string; short: string; className: string }[] = [
  { id: "name", label: "Equipo", short: "Equipo", className: "text-left" },
  { id: "played", label: "Partidos", short: "PJ", className: "hidden w-24 text-right sm:table-cell" },
  { id: "scored", label: "A favor", short: "GF", className: "w-14 text-right sm:w-24" },
  { id: "conceded", label: "En contra", short: "GC", className: "w-14 text-right sm:w-28" },
  { id: "diff", label: "Diferencia", short: "Dif.", className: "w-[4.5rem] text-right sm:w-60" },
  { id: "form", label: "Últimos 5", short: "Últimos 5", className: "hidden w-44 text-right lg:table-cell" },
];

const FORM_POINTS = { W: 3, D: 1, L: 0 };

function toRow(team: TeamWithStats) {
  const s = team.stats;
  const played = s ? s.homeMatchesPlayed + s.awayMatchesPlayed : 0;
  const scored = s && played ? (s.goalsScoredHome + s.goalsScoredAway) / played : 0;
  const conceded = s && played ? (s.goalsConcededHome + s.goalsConcededAway) / played : 0;
  const results = s?.form ?? [];
  return {
    team,
    results,
    name: team.name,
    played,
    scored,
    conceded,
    diff: scored - conceded,
    form: results.reduce((sum, r) => sum + FORM_POINTS[r], 0),
  };
}

const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function signed(value: number): string {
  const text = formatDecimal(Math.abs(value));
  return Number(value.toFixed(2)) === 0 ? text : `${value > 0 ? "+" : "−"}${text}`;
}

export default function TeamsTable({ teams, league }: { teams: TeamWithStats[]; league: string }) {
  const [sort, setSort] = useState<{ column: Column; ascending: boolean }>({ column: "diff", ascending: false });
  const [query, setQuery] = useState("");
  const body = useRef<HTMLTableSectionElement>(null);
  useFlip(body, `${sort.column}${sort.ascending}`);

  const rows = useMemo(() => teams.map(toRow), [teams]);
  const maxDiff = Math.max(0.01, ...rows.map((r) => Math.abs(r.diff)));

  const visible = useMemo(() => {
    const direction = sort.ascending ? 1 : -1;
    return rows
      .filter((r) => normalize(r.name).includes(normalize(query.trim())))
      .sort((a, b) =>
        sort.column === "name"
          ? direction * a.name.localeCompare(b.name, "es")
          : direction * (a[sort.column] - b[sort.column]) || a.name.localeCompare(b.name, "es")
      );
  }, [rows, query, sort]);

  // Recibir menos goles es mejor: esa columna y los nombres arrancan de menor a mayor.
  const sortBy = (column: Column) =>
    setSort((s) => ({
      column,
      ascending: s.column === column ? !s.ascending : column === "name" || column === "conceded",
    }));

  return (
    <section aria-label="Equipos">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-4">
        <p className="text-[15px] text-suave">Goles promedio por partido. Tocá una columna para ordenar.</p>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar equipo"
          aria-label="Buscar equipo"
          className="h-11 w-full rounded-md border border-linea bg-panel px-3 text-base placeholder:text-suave sm:w-64"
        />
      </div>

      {visible.length === 0 ? (
        <p className="border-t border-linea py-10 text-suave">
          {query ? `Ningún equipo coincide con “${query}”. Probá con otro nombre.` : "Todavía no hay equipos cargados para esta competición."}
        </p>
      ) : (
        <table className="w-full table-fixed overflow-hidden rounded-lg bg-panel">
          <thead>
            <tr className="border-b border-linea text-sm">
              {COLUMNS.map((c) => {
                const active = sort.column === c.id;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={active ? (sort.ascending ? "ascending" : "descending") : "none"}
                    className={`p-0 ${c.className}`}
                  >
                    <button
                      onClick={() => sortBy(c.id)}
                      className={`h-11 w-full px-2 [text-align:inherit] focus-visible:-outline-offset-2 sm:px-4 ${
                        active ? "font-bold" : "font-medium text-suave hover:text-tinta"
                      }`}
                    >
                      <abbr title={c.label} className="no-underline sm:hidden">{c.short}</abbr>
                      <span className="hidden sm:inline">{c.label}</span>
                      {active && (
                        <svg
                          viewBox="0 0 10 6"
                          className={`ml-1 inline h-1.5 w-2.5 transition-transform ${sort.ascending ? "rotate-180" : ""}`}
                          aria-hidden
                        >
                          <path d="M0 0h10L5 6z" fill="currentColor" />
                        </svg>
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody ref={body} className="cifras">
            {visible.map((r) => (
              <tr key={r.team.id} data-flip={r.team.id} className="border-b border-linea last:border-0">
                <td className="px-2 py-2.5 sm:px-4">
                  <span className="flex items-center gap-3">
                    <TeamBadge team={r.team} size={30} />
                    <span className="min-w-0">
                      <a href={href({ screen: "equipo", league, team: r.team.id })} className="block py-0.5 font-semibold leading-snug underline-offset-4 hover:underline">
                        {r.name}
                      </a>
                      <span className="mt-1 block lg:hidden">
                        <FormBadges form={r.results} />
                      </span>
                    </span>
                  </span>
                </td>
                <td className="hidden px-4 text-right sm:table-cell">{r.played}</td>
                <td className="px-2 text-right sm:px-4">{formatDecimal(r.scored)}</td>
                <td className="px-2 text-right sm:px-4">{formatDecimal(r.conceded)}</td>
                <td className="px-2 sm:px-4">
                  <span className="flex items-center justify-end gap-3">
                    <span className="relative hidden h-3 flex-1 sm:block" aria-hidden>
                      <span className="absolute inset-y-[-4px] left-1/2 w-px bg-suave" />
                      <span
                        className={`absolute inset-y-0 ${r.diff >= 0 ? "left-1/2 bg-tinta" : "right-1/2 bg-suave/50"}`}
                        style={{ width: `${(Math.abs(r.diff) / maxDiff) * 50}%` }}
                      />
                    </span>
                    <span className="w-14 text-right font-semibold">{signed(r.diff)}</span>
                  </span>
                </td>
                <td className="hidden px-4 text-right lg:table-cell">
                  <FormBadges form={r.results} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="pt-3 text-sm text-suave">G ganó, E empató, P perdió. El partido más reciente está a la derecha.</p>
    </section>
  );
}
