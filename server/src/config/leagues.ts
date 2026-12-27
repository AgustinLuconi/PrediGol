import { LeagueConfig } from "../types";

/**
 * Competiciones soportadas. `apiFootballId` corresponde al id de liga
 * usado por API-FOOTBALL (https://www.api-football.com/) para modo "live".
 */
export const LEAGUES: LeagueConfig[] = [
  { slug: "premier-league", name: "Premier League", country: "Inglaterra", apiFootballId: 39, tier: "liga", flag: "🏴" },
  { slug: "la-liga", name: "La Liga", country: "España", apiFootballId: 140, tier: "liga", flag: "🇪🇸" },
  { slug: "serie-a", name: "Serie A", country: "Italia", apiFootballId: 135, tier: "liga", flag: "🇮🇹" },
  { slug: "bundesliga", name: "Bundesliga", country: "Alemania", apiFootballId: 78, tier: "liga", flag: "🇩🇪" },
  { slug: "ligue-1", name: "Ligue 1", country: "Francia", apiFootballId: 61, tier: "liga", flag: "🇫🇷" },
  { slug: "eredivisie", name: "Eredivisie", country: "Países Bajos", apiFootballId: 88, tier: "liga", flag: "🇳🇱" },
  { slug: "primeira-liga", name: "Primeira Liga", country: "Portugal", apiFootballId: 94, tier: "liga", flag: "🇵🇹" },
  { slug: "championship", name: "Championship", country: "Inglaterra", apiFootballId: 40, tier: "liga", flag: "🏴" },
  { slug: "liga-profesional-argentina", name: "Liga Profesional Argentina", country: "Argentina", apiFootballId: 128, tier: "liga", flag: "🇦🇷" },
  { slug: "brasileirao", name: "Brasileirão Série A", country: "Brasil", apiFootballId: 71, tier: "liga", flag: "🇧🇷" },
  { slug: "champions-league", name: "UEFA Champions League", country: "Europa", apiFootballId: 2, tier: "copa", flag: "⭐" },
  { slug: "libertadores", name: "CONMEBOL Libertadores", country: "Sudamérica", apiFootballId: 13, tier: "copa", flag: "🏆" },
  { slug: "mundial", name: "Copa Mundial de la FIFA", country: "Mundial", apiFootballId: 1, tier: "seleccion", flag: "🌍" },
];

export function getLeagueBySlug(slug: string): LeagueConfig | undefined {
  return LEAGUES.find((l) => l.slug === slug);
}
