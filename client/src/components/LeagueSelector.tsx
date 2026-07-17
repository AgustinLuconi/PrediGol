import { LeagueConfig, LeagueTier } from "../types";

const TIER_LABELS: Record<LeagueTier, string> = {
  liga: "Ligas nacionales",
  copa: "Copas internacionales",
  seleccion: "Selecciones",
};

const TIER_ORDER: LeagueTier[] = ["liga", "copa", "seleccion"];

interface Props {
  leagues: LeagueConfig[];
  selected: string | null;
  onSelect: (slug: string) => void;
}

export default function LeagueSelector({ leagues, selected, onSelect }: Props) {
  const grouped = TIER_ORDER.map((tier) => ({
    tier,
    items: leagues.filter((l) => l.tier === tier),
  })).filter((g) => g.items.length > 0);

  return (
    <nav className="space-y-4">
      {grouped.map(({ tier, items }) => (
        <div key={tier}>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {TIER_LABELS[tier]}
          </h2>
          <div className="flex flex-wrap gap-2">
            {items.map((league) => {
              const isActive = league.slug === selected;
              return (
                <button
                  key={league.slug}
                  onClick={() => onSelect(league.slug)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "border-pitch-400 bg-pitch-500/20 text-pitch-200"
                      : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800"
                  }`}
                >
                  <span aria-hidden>{league.flag}</span>
                  {league.name}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
