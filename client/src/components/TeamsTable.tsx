import { Team, TeamStats } from "../types";
import TeamBadge from "./TeamBadge";
import FormBadges from "./FormBadges";

type TeamWithStats = Team & { stats: TeamStats | null };

function avgGoals(stats: TeamStats | null): { scored: number; conceded: number } {
  if (!stats) return { scored: 0, conceded: 0 };
  const matches = stats.homeMatchesPlayed + stats.awayMatchesPlayed;
  if (matches === 0) return { scored: 0, conceded: 0 };
  const scored = (stats.goalsScoredHome + stats.goalsScoredAway) / matches;
  const conceded = (stats.goalsConcededHome + stats.goalsConcededAway) / matches;
  return { scored: Number(scored.toFixed(2)), conceded: Number(conceded.toFixed(2)) };
}

export default function TeamsTable({ teams }: { teams: TeamWithStats[] }) {
  const sorted = [...teams].sort((a, b) => avgGoals(b.stats).scored - avgGoals(a.stats).scored);

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-800 bg-slate-900/80 text-left text-xs uppercase tracking-wider text-slate-400">
            <th className="px-4 py-3">Equipo</th>
            <th className="px-4 py-3 text-center">PJ</th>
            <th className="px-4 py-3 text-center">Goles a favor (prom.)</th>
            <th className="px-4 py-3 text-center">Goles en contra (prom.)</th>
            <th className="px-4 py-3 text-center">Forma reciente</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((team) => {
            const goals = avgGoals(team.stats);
            const matches = (team.stats?.homeMatchesPlayed ?? 0) + (team.stats?.awayMatchesPlayed ?? 0);
            return (
              <tr key={team.id} className="border-b border-slate-900 last:border-0 hover:bg-slate-900/50">
                <td className="flex items-center gap-2 px-4 py-2.5">
                  <TeamBadge name={team.name} size="sm" />
                  <span className="font-medium text-slate-100">{team.name}</span>
                </td>
                <td className="px-4 py-2.5 text-center text-slate-300">{matches}</td>
                <td className="px-4 py-2.5 text-center text-pitch-300">{goals.scored}</td>
                <td className="px-4 py-2.5 text-center text-amber-300">{goals.conceded}</td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-center">
                    <FormBadges form={team.stats?.form ?? []} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
