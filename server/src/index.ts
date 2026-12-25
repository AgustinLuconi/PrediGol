import "./env";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { apiRouter } from "./routes/api";
import { isLiveModeAvailable } from "./services/apiFootballClient";
import { isFootballDataAvailable } from "./services/footballDataClient";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

app.use("/api", apiRouter);

app.get("/", (_req, res) => {
  res.json({
    name: "Predicción de Partidos API",
    liveMode: isLiveModeAvailable(),
    docs: "/api/leagues",
  });
});

app.use((req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.path}` });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor", detail: err.message });
});

app.listen(PORT, () => {
  console.log(`API de predicción de partidos escuchando en http://localhost:${PORT}`);
  const sources = [
    isLiveModeAvailable() && "API-FOOTBALL",
    isFootballDataAvailable() && "football-data.org",
    "openfootball",
    "datos de ejemplo",
  ].filter(Boolean);
  console.log(`Fuentes de datos, en orden: ${sources.join(" > ")}`);
});
