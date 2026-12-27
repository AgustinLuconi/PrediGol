import fs from "node:fs";
import path from "node:path";
import compression from "compression";
import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { createGroupsRouter } from "./groups/routes";
import { apiRouter } from "./routes/api";
import { NoDataError } from "./services/dataProvider";

const CLIENT_DIR = path.join(__dirname, "..", "..", "client", "dist");

/** Dirección pública, para que la vista previa de los enlaces compartidos tenga imagen. */
const publicUrl = () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");

export function createApp(clientDir = CLIENT_DIR) {
  const production = process.env.NODE_ENV === "production";
  const app = express();
  app.disable("x-powered-by");
  app.use(compression());
  app.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    next();
  });
  // Publicada, la app y la API comparten dirección: no hace falta abrir la API a otros sitios.
  if (!production) app.use(cors());

  app.use("/api", apiRouter);
  app.use("/api/prode", createGroupsRouter());
  app.use("/api", (req, res) => {
    res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
  });

  // Con `npm run build` hecho, el mismo servidor entrega la app.
  const indexFile = path.join(clientDir, "index.html");
  if (fs.existsSync(indexFile)) {
    const index = fs.readFileSync(indexFile, "utf8").replace('content="/og.png"', `content="${publicUrl()}/og.png"`);
    const sendIndex = (_req: Request, res: Response) => {
      res.set("Cache-Control", "no-cache").type("html").send(index);
    };
    app.get(["/", "/index.html"], sendIndex);
    // Los archivos de assets/ llevan un hash en el nombre: nunca cambian.
    app.use("/assets", express.static(path.join(clientDir, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }));
    app.use(express.static(clientDir, { index: false, maxAge: "1h" }));
  } else {
    app.get("/", (_req, res) => {
      res.json({ name: "Predicción de Partidos API", docs: "/api/leagues" });
    });
  }

  app.use((req, res) => {
    res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.path}` });
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof NoDataError) return res.status(503).json({ error: err.message });
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.status === 404 ? "No encontrado" : "Pedido inválido" });
    console.error(err);
    res.status(500).json({ error: "Error interno del servidor", ...(production ? {} : { detail: err.message }) });
  });

  return app;
}
