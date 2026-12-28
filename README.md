# PrediGol ⚽ — Predicción de partidos de fútbol

Aplicación web full-stack que predice resultados de partidos de fútbol usando
un **modelo estadístico de Poisson** basado en el rendimiento histórico de
cada equipo (goles anotados y recibidos, y contra qué rivales).

Cubre las siguientes competiciones:

- 🏴 Premier League (Inglaterra)
- 🇪🇸 La Liga (España)
- 🇮🇹 Serie A (Italia)
- 🇩🇪 Bundesliga (Alemania)
- 🇫🇷 Ligue 1 (Francia)
- 🇦🇷 Liga Profesional Argentina
- 🇳🇱 Eredivisie, 🇵🇹 Primeira Liga y 🏴󠁧󠁢󠁥󠁮󠁧󠁿 Championship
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
  modelo de Poisson. Cruza la fuerza de ataque y defensa de cada equipo, obtiene
  los goles esperados de cada uno y construye la matriz de probabilidades de marcador para derivar:
  - Probabilidades 1X2 (victoria local / empate / victoria visitante)
  - Marcadores más probables
  - Líneas de over/under de goles (1.5, 2.5, 3.5)
  - Probabilidad de que ambos equipos anoten (BTTS)
  - Un nivel de confianza según la cantidad de partidos analizados
- **Fuerza de cada equipo** (`src/services/teamStrength.ts`): ataque y defensa según los rivales que tuvo,
  con los partidos recientes pesando más. Usa la temporada actual y la anterior; con football-data.org, la
  anterior se guarda en la base (`src/services/seasonStore.ts`) para no pedirla cada vez.

  Comprobado en 4.149 partidos de cinco ligas (2023-24 a 2026-27) que no se usaron para ajustarlo:

  | | Antes | Ahora |
  |---|---|---|
  | Aciertos | 51,2% | 53,4% |
  | Error de las probabilidades (log loss, menos es mejor) | 1,0025 | 0,9805 |

  En la Champions (342 partidos de 2024-25 y 2025-26) pasó de 57,3% a 58,8%. También se probó corregir los
  empates (Dixon-Coles) y sumar la racha reciente: no mejoraban, así que quedaron afuera.
- **Tabla y proyección** (`src/services/standings.ts`): posiciones de cada liga, con sus desempates, y la chance de
  salir campeón, terminar arriba o descender. Juega 5.000 veces los partidos que faltan. Comprobado en 33 temporadas:
  lo que marcaba más de 80% se cumplió entre el 88% y el 98% de las veces. Con football-data.org descuenta los
  puntos que quita la liga; las promociones y los reducidos no están contados.
- **Resultados firmes**: el plan gratuito de football-data.org a veces devuelve una copia vieja y los partidos
  terminados vuelven a figurar como pendientes. Con base de datos, cada resultado se guarda (`known_results`) y no se
  pierde, salvo que la fuente lo anule. En la Premier, los que faltan se completan con FPL Core Insights.
- **Previa de cada partido** (`src/services/preview.ts`): por qué el modelo ve favorito a un equipo, qué puede
  complicarlo, los últimos cruces y las bajas. Se arma con reglas sobre los datos, sin inteligencia artificial.
- **Ocasiones, bajas y goleadores de la Premier** (`src/services/premierExtras.ts`): de
  [FPL Core Insights](https://github.com/olbauday/FPL-Core-Insights), gratis y sin clave. Su autor permite usarlo en
  sitios web y pide un enlace, que está en el pie. El modelo mezcla los goles con la calidad de las ocasiones (xG).
  La mejora es chica: en siete temporadas (2.070 partidos) pasa de 51,8% a 52,8% de aciertos, y en algunas no
  acierta más. Lo que mejora siempre son las probabilidades: el error (log loss) bajó en las siete. De esos
  partidos, 1.344 se usaron para elegir cuánto pesa el xG. Las bajas se muestran, pero no cambian las
  probabilidades. Los goleadores se actualizan al cerrar cada fecha; las asistencias siguen el criterio del juego
  oficial Fantasy Premier League, que puede contar más que otras tablas. Si la fuente falla, el modelo sigue solo con los goles.
- **Varias fuentes de datos** (`src/services/dataProvider.ts`), en orden de preferencia:
  1. **Historial local (`historical`)**: si poblaste la base de datos con
     `npm run ingest` (ver más abajo), las estadísticas de cada equipo se
     calculan a partir de varias temporadas de partidos reales guardados en
     SQLite, ponderando los partidos más recientes por sobre los antiguos
     (decaimiento exponencial). Es la fuente más precisa.
  2. **En vivo (`live`)**: si configurás `API_FOOTBALL_KEY` pero todavía no
     corriste la ingesta, se usa la tabla de posiciones actual de
     [API-FOOTBALL](https://www.api-football.com/) como estadística.
  3. **football-data.org (`football-data`)**: con `FOOTBALL_DATA_KEY`, partidos,
     resultados y escudos de la temporada en un solo pedido por competición.
  4. **openfootball (`openfootball`)**: sin clave, calendario y resultados
     reales de dominio público. Combina hasta tres temporadas.
  5. **Demo (`demo`)**: solo con `SHOW_DEMO=true`, datos de ejemplo generados de forma
     determinística (`src/data/mock`) con equipos reales de cada
     competición, para que la app funcione "out of the box".

  Si la API externa falla o no tiene datos para una competición (p. ej. el
  Mundial fuera de su ventana de disputa), la app cae automáticamente al
  siguiente nivel de la lista.
- **Historial de partidos** (`src/db/`, `src/services/historicalDataProvider.ts`):
  base SQLite local (vía el módulo nativo `node:sqlite`, sin dependencias de
  compilación) que guarda partidos finalizados de varias temporadas por
  competición. El cálculo de estadísticas pondera cada partido según su
  antigüedad (vida media de ~260 días), para que el rendimiento reciente
  pese más que el de hace dos o tres temporadas.
- **Evaluación del modelo** (`src/services/modelEvaluation.ts`): predice cada partido jugado solo con lo
  que se sabía antes y mide cuánto acierta.
- **Champions con datos de liga** (`src/services/domesticForm.ts`): con football-data.org, cada equipo parte
  de lo que hizo en su liga, ajustado por el nivel de esa liga. Usa siete ligas (Inglaterra, España, Italia,
  Alemania, Francia, Portugal y Países Bajos), con un pedido por liga a la API.
- **Corrección por poca muestra**: la fuerza de cada equipo se acerca al promedio de la competición
  cuando tiene pocos partidos, para no dar predicciones demasiado seguras.
- Cache en memoria con TTL configurable para no exceder límites de la API externa.

### Frontend (`client/`)

- **Inicio**: agenda por día de las competiciones que seguís, con un partido destacado (el más definido,
  el más parejo o el de más goles).
- **Simulador**: enfrentá a dos equipos cualquiera de una competición y jugá el partido, sorteando
  el marcador con las probabilidades del modelo.
- **Mi Prode**: tus pronósticos L/E/V, comparados con el modelo, y un punto por cada acierto cuando se juega
  el partido. Se guardan en el navegador.
- **Prode con amigos**: grupos por invitación con pronóstico del marcador (3 puntos el exacto, 1 el resultado),
  tabla de posiciones, general y por fecha (de martes a lunes, con su ganador), evolución de los puntos,
  rachas, medallas, comodín opcional (un partido por fecha vale doble; lo activa quien administra el grupo) y el
  modelo como un participante más. Cada persona entra con un enlace personal, sin
  contraseña ni mail; en la base se guarda solo su nombre, el hash de ese enlace y sus pronósticos. Los
  pronósticos ajenos se ven recién cuando empieza el partido (`server/src/groups/`). Inicio avisa qué partidos de
  los próximos dos días faltan pronosticar.
- **Resultados**: partidos jugados, con lo que decía el modelo antes de cada uno y cuánto acierta.
- **Ficha de equipo**: ataque y defensa de local y visitante contra el promedio, posición en la
  competición y próximo partido.
- **Cómo funciona**: explicación del modelo con una matriz interactiva.
- **Competiciones** en una barra lateral agrupada por tipo (tira deslizable en pantallas chicas).
- **Partidos**: lista por día con las probabilidades local / empate / visita de cada cruce,
  ordenable por fecha, por partidos más definidos o por más goles. El análisis se ve al lado
  de la lista en escritorio y debajo del partido elegido en el celular.
- **Análisis**: franjas 1X2 proporcionales, matriz con todos los marcadores posibles (se recalcula
  en el cliente a partir de los goles esperados), goles en el partido y nivel de confianza.
- **Equipos**: tabla ordenable y con buscador, con goles por partido, diferencia y últimos 5 resultados.
- Cada pantalla tiene su URL (`#la-liga`, `#la-liga-equipos`, `#simulador-la-liga`, `#prode-la-liga`).
- Tema claro y oscuro, diseño responsive y respeto por `prefers-reduced-motion`.

#### Paleta

Definida como variables CSS en `client/src/index.css` y expuesta en Tailwind. El color saturado
se usa solo para los datos; botones, pestañas y selección usan tinta.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `local` | `#2B54F5` | `#3A60FA` | Gana el local |
| `empate` | `#6B6785` | `#6B668A` | Empate |
| `visita` | `#D9213E` | `#DB2845` | Gana la visita |
| `tinta` | `#1B1630` | `#F3F1FB` | Texto y controles activos |
| `suave` | `#625D7A` | `#AAA4C5` | Texto secundario |
| `linea` | `#DDDBE7` | `#362F54` | Divisores |
| `panel` | `#FFFFFF` | `#1C1730` | Superficies |
| `fondo` | `#F3F2F8` | `#120E21` | Fondo |

## Requisitos

- Node.js >= 22.12 (el backend usa el módulo nativo `node:sqlite` para el historial de partidos)

## Instalación

```bash
npm install
```

Instala las dependencias de ambos workspaces (`server` y `client`).

## Fuentes de datos

La app prueba las fuentes en este orden y usa la primera que tenga datos de la competición:

| Fuente | Clave | Qué aporta | Límites |
|---|---|---|---|
| [API-FOOTBALL](https://www.api-football.com/) | `API_FOOTBALL_KEY` | Todas las competiciones | Gratis: 100 pedidos por día; puede no incluir la temporada actual |
| [football-data.org](https://www.football-data.org/) | `FOOTBALL_DATA_KEY` (gratis) | Partidos, resultados al día y escudos | 10 pedidos por minuto; sin Argentina ni Libertadores |
| [openfootball](https://github.com/openfootball) | No necesita | Calendario y resultados reales, dominio público | Lo cargan voluntarios: los resultados pueden atrasarse semanas |
| Datos de ejemplo | No necesita | Equipos reales con estadísticas inventadas | Solo con `SHOW_DEMO=true` |

| Competición | openfootball | football-data.org |
|---|---|---|
| Premier League, La Liga, Serie A, Bundesliga, Ligue 1 | Sí | Sí |
| Brasileirão, Mundial | Sí | Sí |
| Eredivisie, Primeira Liga, Championship | Sí | Sí |
| Champions League | No | Sí |
| Liga Profesional Argentina, Libertadores | No | No |

Para usar claves, copiá `.env.example` a `.env` en la raíz del proyecto y completá las que tengas:

```bash
cp .env.example .env
```

Solo se muestran las competiciones con datos reales. La Liga Profesional Argentina y la Libertadores quedan
ocultas mientras no haya una fuente gratuita que permita usarlas en una app pública.

La app siempre indica de dónde salen los datos y hasta qué fecha hay resultados.

## Poblar el historial de partidos (predicciones más precisas)

Con una `API_FOOTBALL_KEY` configurada, podés descargar varias temporadas de
resultados reales y guardarlas en una base SQLite local. El motor de
predicción usa automáticamente ese historial (ponderado por antigüedad) en
lugar de la tabla de posiciones de la temporada actual, lo que mejora
notablemente la precisión.

```bash
# Todas las competiciones, últimas 2 temporadas (por defecto)
npm run ingest

# Una liga puntual, más temporadas
npm run ingest -- --leagues=premier-league --season-count=4

# Temporadas específicas (útil para copas/mundiales, cuyo "season"
# es el año del torneo, no una temporada anual)
npm run ingest -- --leagues=mundial --seasons=2022,2018,2014

# Ajustar la pausa entre pedidos si tu plan de API-FOOTBALL tiene
# un límite de requests por minuto más estricto (por defecto 1300ms)
npm run ingest -- --delay-ms=2000
```

El plan gratuito de API-FOOTBALL tiene límite de requests diarios: el script
ya espera entre pedidos y podés correrlo en varias tandas (por liga) si hace
falta. Podés revisar cuántos partidos hay guardados por competición con:

```
GET /api/leagues/:slug/history-status
```

La ubicación del archivo SQLite se puede cambiar con `HISTORICAL_DB_PATH`
en tu `.env` (por defecto `server/data/predigol.sqlite`, ignorado por git).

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

## Publicar

El servidor entrega también la app ya compilada, así que alcanza con un solo servicio:

```bash
npm run build
npm start        # todo en http://localhost:4000
```

El archivo `render.yaml` la deja lista para el plan gratuito de [Render](https://render.com):

1. Creá una cuenta en Render con tu usuario de GitHub.
2. Elegí **New > Blueprint** y seleccioná este repositorio.
3. Cuando pida `FOOTBALL_DATA_KEY`, pegá tu clave. Queda guardada en Render, no en el repositorio.
4. Confirmá. Cada cambio que llegue a la rama principal se publica solo.

En el plan gratuito, el servicio se duerme tras 15 minutos sin visitas y la siguiente tarda cerca de un minuto.

### Activar el Prode con amigos

Necesita una base PostgreSQL. La gratuita de [Neon](https://neon.com) alcanza:

1. Creá un proyecto en Neon y copiá la dirección de conexión (empieza con `postgresql://`).
2. En Render, abrí el servicio `predigol` > **Environment** y agregá `DATABASE_URL` con esa dirección.
3. Guardá. Las tablas se crean solas la primera vez que alguien entra.

La dirección incluye la contraseña de la base: va solo en Render o en tu `.env`, nunca en el repositorio.

### Avisos en el celular

Cada jugador puede activarlos en **Prode > Con amigos**. No hay que configurar claves: se crean solas y quedan en la
base. La tarea `.github/workflows/avisos.yml` despierta al servidor cada dos horas, de 10 a 22, y el servidor avisa
los partidos sin pronosticar de las próximas 14 horas, como mucho dos veces por día a cada dispositivo.

- Si publicás la app en otra dirección, cambiala en ese archivo.
- GitHub pausa las tareas programadas de un repositorio público tras 60 días sin actividad: se reactivan en **Actions**.
- En iPhone y iPad solo funcionan con la app agregada a la pantalla de inicio.

Condiciones de football-data.org a respetar: el crédito del pie de página tiene que quedar visible, y los
escudos de los clubes necesitan permiso para publicarse (`SHOW_TEAM_LOGOS=false` usa escudos neutros).

## Tests

```bash
npm test
```

Corre las pruebas del motor de predicción y de la capa de historial
(`server/src/tests`) y de las fuentes de datos abiertas, que validan que las probabilidades sumen 1, que la
ventaja de localía se refleje correctamente, que un equipo más fuerte sea
favorito, y que el decaimiento por antigüedad pondere correctamente los
partidos recientes por sobre los viejos.

## Endpoints principales de la API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/leagues` | Lista de competiciones soportadas |
| GET | `/api/leagues/:slug/fixtures` | Próximos partidos de una competición |
| GET | `/api/leagues/:slug/teams` | Equipos y sus estadísticas |
| GET | `/api/leagues/:slug/fixtures/:id/predict` | Predicción de un partido puntual |
| GET | `/api/leagues/:slug/simulate?home=ID&away=ID` | Predicción de un cruce hipotético entre dos equipos |
| GET | `/api/leagues/:slug/results` | Últimos resultados con lo que decía el modelo, y su porcentaje de aciertos (`?ids=1,2` para partidos puntuales) |
| GET | `/api/leagues/:slug/scorers` | Goleadores (solo Premier League) |
| GET | `/api/leagues/:slug/standings` | Tabla de posiciones y proyección |
| GET | `/api/leagues/:slug/predictions` | Predicciones de todos los próximos partidos |
| GET | `/api/leagues/:slug/history-status` | Estado del historial ingerido (partidos y temporadas guardadas) |

El Prode con amigos usa `/api/prode` (`me`, `groups`, `picks`, `push`), con el enlace personal en `Authorization: Bearer`.

## Notas

Las predicciones son estimaciones probabilísticas basadas en estadísticas
históricas; no constituyen garantía de resultado ni son una recomendación
de apuestas.
