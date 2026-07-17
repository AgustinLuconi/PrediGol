/**
 * Listas de equipos usadas en MODO DEMO (sin API key configurada).
 * El orden importa: los primeros equipos de cada lista reciben una
 * "fuerza" base mayor en el generador de datos (data/mock/mockDataService.ts),
 * de forma que las predicciones resulten realistas (favoritos vs. underdogs).
 */
export const TEAM_LISTS: Record<string, string[]> = {
  "premier-league": [
    "Manchester City", "Arsenal", "Liverpool", "Aston Villa", "Tottenham Hotspur",
    "Chelsea", "Newcastle United", "Manchester United", "West Ham United", "Crystal Palace",
    "Brighton & Hove Albion", "Bournemouth", "Fulham", "Wolverhampton Wanderers", "Everton",
    "Brentford", "Nottingham Forest", "Luton Town", "Burnley", "Sheffield United",
  ],
  "la-liga": [
    "Real Madrid", "Barcelona", "Atlético de Madrid", "Girona", "Athletic Club",
    "Real Sociedad", "Real Betis", "Villarreal", "Valencia", "Sevilla",
    "Osasuna", "Getafe", "Celta de Vigo", "Rayo Vallecano", "Mallorca",
    "Las Palmas", "Alavés", "Cádiz", "Granada", "Almería",
  ],
  "serie-a": [
    "Inter de Milán", "AC Milan", "Juventus", "Nápoles", "Atalanta",
    "Bologna", "AS Roma", "Lazio", "Fiorentina", "Torino",
    "Genoa", "Monza", "Hellas Verona", "Lecce", "Udinese",
    "Cagliari", "Empoli", "Frosinone", "Sassuolo", "Salernitana",
  ],
  bundesliga: [
    "Bayer Leverkusen", "Bayern Múnich", "VfB Stuttgart", "RB Leipzig", "Borussia Dortmund",
    "Eintracht Frankfurt", "Hoffenheim", "Heidenheim", "Werder Bremen", "SC Friburgo",
    "FC Augsburg", "Borussia Mönchengladbach", "Wolfsburgo", "Union Berlin", "Bochum",
    "Mainz 05", "FC Colonia", "Darmstadt 98",
  ],
  "ligue-1": [
    "Paris Saint-Germain", "Mónaco", "Brest", "Lille", "Niza",
    "Lens", "Marsella", "Rennes", "Reims", "Toulouse",
    "Estrasburgo", "Montpellier", "Le Havre", "Metz", "Nantes",
    "Lorient", "Clermont Foot", "Lyon",
  ],
  "liga-profesional-argentina": [
    "River Plate", "Boca Juniors", "Racing Club", "Independiente", "San Lorenzo",
    "Estudiantes de La Plata", "Talleres", "Vélez Sarsfield", "Argentinos Juniors", "Huracán",
    "Newell's Old Boys", "Rosario Central", "Lanús", "Banfield", "Godoy Cruz",
    "Unión La Plata", "Gimnasia La Plata", "Platense", "Instituto", "Central Córdoba",
    "Belgrano", "Tigre", "Sarmiento", "Barracas Central",
  ],
  brasileirao: [
    "Palmeiras", "Flamengo", "Atlético Mineiro", "Fluminense", "Botafogo",
    "Internacional", "Grêmio", "Corinthians", "São Paulo", "Santos",
    "Cruzeiro", "Bahia", "Fortaleza", "Athletico Paranaense", "Vasco da Gama",
    "Red Bull Bragantino", "Cuiabá", "Criciúma", "Juventude", "Atlético Goianiense",
  ],
  "champions-league": [
    "Real Madrid", "Manchester City", "Bayern Múnich", "Paris Saint-Germain", "Barcelona",
    "Liverpool", "Inter de Milán", "Arsenal", "Borussia Dortmund", "Atlético de Madrid",
    "Juventus", "Nápoles", "Benfica", "Porto", "RB Leipzig", "PSV Eindhoven",
  ],
  libertadores: [
    "River Plate", "Boca Juniors", "Palmeiras", "Flamengo", "Fluminense",
    "Racing Club", "Atlético Mineiro", "Grêmio", "Independiente del Valle", "Nacional",
    "Peñarol", "Colo-Colo", "Universitario", "São Paulo", "Botafogo", "Cerro Porteño",
  ],
  mundial: [
    "Argentina", "Brasil", "Francia", "Inglaterra", "España",
    "Alemania", "Portugal", "Países Bajos", "Italia", "Bélgica",
    "Croacia", "Uruguay", "Estados Unidos", "México", "Marruecos",
    "Japón", "Corea del Sur", "Senegal", "Colombia", "Ecuador",
    "Chile", "Suiza", "Dinamarca", "Polonia",
  ],
};
