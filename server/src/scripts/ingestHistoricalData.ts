import "dotenv/config";
import { LEAGUES, getLeagueBySlug } from "../config/leagues";
import { fetchFinishedFixtures, isLiveModeAvailable } from "../services/apiFootballClient";
import { countMatchesForLeague, recordIngestion, upsertMatches } from "../db/historicalRepository";
import { StoredMatch } from "../db/historicalRepository";

interface CliArgs {
  leagues: string[];
  seasons: number[];
  delayMs: number;
}

function parseArgs(argv: string[]): CliArgs {
  const flags: Record<string, string> = {};
  for (const arg of argv) {
    const match = arg.match(/^--([\w-]+)=(.*)$/);
    if (match) flags[match[1]] = match[2];
  }

  const leagues = flags.leagues ? flags.leagues.split(",").map((s) => s.trim()) : LEAGUES.map((l) => l.slug);

  let seasons: number[];
  if (flags.seasons) {
    seasons = flags.seasons.split(",").map((s) => Number(s.trim()));
  } else {
    const base = Number(process.env.API_FOOTBALL_SEASON) || new Date().getFullYear();
    const count = flags["season-count"] ? Number(flags["season-count"]) : 2;
    seasons = Array.from({ length: count }, (_, i) => base - i);
  }

  const delayMs = flags["delay-ms"] ? Number(flags["delay-ms"]) : 1300;

  return { leagues, seasons, delayMs };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ingestLeagueSeason(leagueSlug: string, season: number): Promise<void> {
  const league = getLeagueBySlug(leagueSlug);
  if (!league) {
    console.warn(`  ⚠️  Liga desconocida "${leagueSlug}", se omite.`);
    return;
  }

  try {
    const matches = await fetchFinishedFixtures(league, season);
    if (matches.length === 0) {
      console.log(`  · ${league.name} ${season}: 0 partidos finalizados (temporada fuera de rango o no incluida en tu plan)`);
      return;
    }

    const stored: StoredMatch[] = matches.map((m) => ({
      fixtureId: m.fixtureId,
      leagueSlug: league.slug,
      season,
      date: m.date,
      homeTeamId: m.homeTeamId,
      homeTeamName: m.homeTeamName,
      awayTeamId: m.awayTeamId,
      awayTeamName: m.awayTeamName,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
      status: m.status,
    }));

    upsertMatches(stored);
    recordIngestion(league.slug, season, stored.length);
    console.log(`  ✓ ${league.name} ${season}: ${stored.length} partidos guardados`);
  } catch (err) {
    const message = (err as any)?.response?.data?.errors ?? (err as Error).message;
    console.error(`  ✗ ${league.name} ${season}: error al descargar (${JSON.stringify(message)})`);
  }
}

async function main() {
  if (!isLiveModeAvailable()) {
    console.error(
      "No hay API_FOOTBALL_KEY configurada. Definila en tu archivo .env para poder descargar el historial " +
        "(ver .env.example). Sin ella la app sigue funcionando en modo demo, pero no hay nada que ingerir."
    );
    process.exit(1);
  }

  const { leagues, seasons, delayMs } = parseArgs(process.argv.slice(2));

  console.log(`Ligas: ${leagues.join(", ")}`);
  console.log(`Temporadas: ${seasons.join(", ")}`);
  console.log(`Pausa entre pedidos: ${delayMs}ms (para no exceder el límite de la API gratuita)\n`);

  for (const leagueSlug of leagues) {
    const league = getLeagueBySlug(leagueSlug);
    console.log(`\n📥 ${league?.name ?? leagueSlug}`);
    for (const season of seasons) {
      await ingestLeagueSeason(leagueSlug, season);
      await sleep(delayMs);
    }
  }

  console.log("\nResumen final (partidos guardados por liga):");
  for (const league of LEAGUES) {
    const total = countMatchesForLeague(league.slug);
    if (total > 0) {
      console.log(`  ${league.flag}  ${league.name}: ${total} partidos`);
    }
  }
  console.log("\nListo. Reiniciá el servidor para que las predicciones usen este historial.");
}

main().catch((err) => {
  console.error("Error inesperado durante la ingesta:", err);
  process.exit(1);
});
