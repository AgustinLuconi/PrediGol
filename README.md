# PrediGol ⚽ — Predicción de partidos de fútbol

Aplicación web full-stack que predice resultados de partidos de fútbol usando
un **modelo estadístico de Poisson** basado en el rendimiento histórico de
cada equipo (goles anotados/recibidos de local y visitante, y forma reciente).

Cubre las siguientes competiciones:

- 🏴 Premier League (Inglaterra)
- 🇪🇸 La Liga (España)
- 🇮🇹 Serie A (Italia)
- 🇩🇪 Bundesliga (Alemania)
- 🇫🇷 Ligue 1 (Francia)
- 🇦🇷 Liga Profesional Argentina
- 🇧🇷 Brasileirão Série A
- ⭐ UEFA Champions League
- 🏆 CONMEBOL Libertadores
- 🌍 Copa Mundial de la FIFA

## Arquitectura

Monorepo con dos paquetes (npm workspaces):

```
server/   API REST en Node.js + TypeScript + Express
client/   Interfaz web en React + TypeScript + Vite + Tailwind CSS
```

### Backend (`server/`)

- **Motor de predicción** (`src/services/predictionEngine.ts`): implementa un
  modelo de Poisson (estilo Dixon-Coles simplificado). Calcula la fuerza de
  ataque/defensa de cada equipo relativa al promedio de la liga, la ajusta con
  un factor de forma reciente, obtiene los goles esperados (xG) de cada
  equipo y construye la matriz de probabilidades de marcador para derivar:
  - Probabilidades 1X2 (victoria local / empate / victoria visitante)
  - Marcadores más probables
  - Líneas de over/under de goles (1.5, 2.5, 3.5)
  - Probabilidad de que ambos equipos anoten (BTTS)
  - Un nivel de confianza según la cantidad de partidos analizados
- **Doble fuente de datos** (`src/services/dataProvider.ts`):
  - **Modo demo** (por defecto, sin configuración): usa datos de ejemplo
    generados de forma determinística (`src/data/mock`) con equipos reales de
    cada competición, para que la app funcione "out of the box" sin
    necesidad de una API key.
  - **Modo en vivo**: si se configura `API_FOOTBALL_KEY`, consume fixtures y
    estadísticas reales desde [API-FOOTBALL](https://www.api-football.com/).
    Si la API externa falla o no tiene datos para una competición (p. ej. el
    Mundial fuera de su ventana de disputa), la app cae automáticamente al
    modo demo para esa liga.
- Cache en memoria con TTL configurable para no exceder límites de la API externa.

### Frontend (`client/`)

- Selector de competiciones agrupadas por tipo (ligas, copas, selecciones).
- Listado de próximos partidos con predicción resumida (barra 1X2) y vista
  expandible con el análisis completo (xG, marcadores probables, over/under, BTTS).
- Tabla de equipos con estadísticas de goles y forma reciente.
- Indicador de fuente de datos (en vivo / demo).
- Diseño responsive, tema oscuro.

## Requisitos

- Node.js >= 18

## Instalación

```bash
npm install
```

Instala las dependencias de ambos workspaces (`server` y `client`).

## Configuración (opcional — modo en vivo)

Copiá `.env.example` a `.env` en la raíz del proyecto y completá tu API key
de [API-FOOTBALL](https://www.api-football.com/) (tienen plan gratuito):

```bash
cp .env.example .env
```

```
API_FOOTBALL_KEY=tu_api_key_aqui
API_FOOTBALL_SEASON=2024
```

Sin `API_FOOTBALL_KEY`, la aplicación funciona igualmente en **modo demo**
con datos de ejemplo realistas para las 10 competiciones.

## Desarrollo

```bash
npm run dev
```

Levanta el backend en `http://localhost:4000` y el frontend en
`http://localhost:5173` (con proxy de `/api` hacia el backend).

También podés correrlos por separado:

```bash
npm run dev:server
npm run dev:client
```

## Build de producción

```bash
npm run build
npm start
```

`npm start` sirve la API compilada (`server/dist`). El build del frontend
queda en `client/dist` y puede desplegarse en cualquier hosting estático
(Vercel, Netlify, etc.), apuntando `/api` al backend desplegado.

## Tests

```bash
npm test
```

Corre las pruebas del motor de predicción (`server/src/tests`), que validan
que las probabilidades sumen 1, que la ventaja de localía se refleje
correctamente y que un equipo más fuerte sea favorito.

## Endpoints principales de la API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/leagues` | Lista de competiciones soportadas |
| GET | `/api/leagues/:slug/fixtures` | Próximos partidos de una competición |
| GET | `/api/leagues/:slug/teams` | Equipos y sus estadísticas |
| GET | `/api/leagues/:slug/fixtures/:id/predict` | Predicción de un partido puntual |
| GET | `/api/leagues/:slug/predictions` | Predicciones de todos los próximos partidos |

## Notas

Las predicciones son estimaciones probabilísticas basadas en estadísticas
históricas; no constituyen garantía de resultado ni son una recomendación
de apuestas.
