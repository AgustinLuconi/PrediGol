import fs from "node:fs";
import http from "node:http";
import { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";

// Las fuentes externas apuntan a un servidor propio, que además se puede apagar.
let failing = false;
let requests = 0;
const team = (id: number) => ({ id, name: `Equipo ${id}`, crest: "https://ejemplo/escudo.png" });
const provider = http.createServer((req, res) => {
  requests++;
  if (failing || !req.url?.startsWith("/competitions/PL/")) return res.writeHead(failing ? 500 : 403).end("{}");
  const matches = Array.from({ length: 80 }, (_, i) => ({
    id: i + 1,
    utcDate: new Date(Date.now() + (i - 70) * 86_400_000).toISOString(),
    status: i < 70 ? "FINISHED" : "TIMED",
    season: { startDate: "2026-08-01" },
    homeTeam: team((i % 4) + 1),
    awayTeam: team(((i + 1) % 4) + 1),
    score: { duration: "REGULAR", fullTime: i < 70 ? { home: i % 3, away: i % 2 } : { home: null, away: null } },
  }));
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ matches }));
});

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FALLÓ: ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`OK: ${message}`);
  }
}

const listen = (server: http.Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`))
  );

async function main() {
  const providerUrl = await listen(provider);
  Object.assign(process.env, {
    NODE_ENV: "production",
    FOOTBALL_DATA_KEY: "clave-de-prueba",
    FOOTBALL_DATA_URL: providerUrl,
    OPENFOOTBALL_URL: `${providerUrl}/nada`,
    PREMIER_EXTRAS_URL: `${providerUrl}/nada`,
    PUBLIC_URL: "https://predigol.ejemplo",
    SHOW_TEAM_LOGOS: "false",
    // 60 ms: permite probar qué pasa cuando los datos guardados vencen.
    CACHE_TTL_MINUTES: "0.001",
  });
  delete process.env.API_FOOTBALL_KEY;
  delete process.env.SHOW_DEMO;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "predigol-"));
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "index.html"), '<title>PrediGol</title><meta property="og:image" content="/og.png" />');
  fs.writeFileSync(path.join(dir, "assets", "a.js"), "1");

  // Se importa después de fijar las variables, porque los módulos las leen al cargarse.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createApp } = require("../app");
  const server = http.createServer(createApp(dir));
  const base = await listen(server);
  const get = (url: string) => fetch(base + url);

  const home = await get("/");
  assert(home.status === 200 && home.headers.get("cache-control") === "no-cache", "entrega la app en la raíz");
  assert((await home.text()).includes("https://predigol.ejemplo/og.png"), "completa la dirección de la imagen para compartir");
  assert(home.headers.get("access-control-allow-origin") === null, "publicada, no abre la API a otros sitios");
  assert((await get("/assets/a.js")).headers.get("cache-control")!.includes("immutable"), "los archivos con hash se guardan");
  assert((await get("/assets/nada.js")).status === 404, "un archivo que no existe da 404");
  assert((await get("/api/nada")).status === 404, "una ruta de API que no existe da 404");

  const { leagues } = (await (await get("/api/leagues")).json()) as { leagues: { slug: string }[] };
  const slugs = leagues.map((l) => l.slug);
  assert(slugs.includes("champions-league") && slugs.length === 11, "ofrece las competiciones con datos reales");
  assert(!slugs.includes("liga-profesional-argentina") && !slugs.includes("libertadores"), "oculta las que solo tienen ejemplos");
  const hidden = await get("/api/leagues/libertadores/predictions");
  assert(hidden.status === 503 && !(await hidden.text()).includes("demo"), "nunca responde con datos inventados");

  const predictions = async () => (await (await get("/api/leagues/premier-league/predictions")).json()) as any;
  const first = await predictions();
  assert(first.source === "football-data" && first.predictions.length > 0, "predice con football-data.org");
  assert(!JSON.stringify(first).includes("escudo.png"), "no publica los escudos");
  assert(!JSON.stringify(first).includes("clave-de-prueba"), "la clave no sale del servidor");

  failing = true;
  await new Promise((resolve) => setTimeout(resolve, 120));
  const before = requests;
  const second = await predictions();
  assert(requests > before && second.source === "football-data", "si la fuente se cae, sigue con los últimos datos");
  assert(second.predictions[0].fixture.id === first.predictions[0].fixture.id, "y conserva los ids que usa Mi Prode");

  server.close();
  provider.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("\nPruebas del servidor publicado finalizadas.");
}

main();
