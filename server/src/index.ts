import "./env";
import { createApp } from "./app";
import { isLiveModeAvailable } from "./services/apiFootballClient";
import { isFootballDataAvailable } from "./services/footballDataClient";

const PORT = Number(process.env.PORT) || 4000;

createApp().listen(PORT, () => {
  console.log(`PrediGol escuchando en http://localhost:${PORT}`);
  const sources = [
    isLiveModeAvailable() && "API-FOOTBALL",
    isFootballDataAvailable() && "football-data.org",
    "openfootball",
    process.env.SHOW_DEMO === "true" && "datos de ejemplo",
  ].filter(Boolean);
  console.log(`Fuentes de datos, en orden: ${sources.join(" > ")}`);
});
