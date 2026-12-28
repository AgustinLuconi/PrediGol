import express, { NextFunction, Request, Response, Router } from "express";
import { rateLimit } from "express-rate-limit";
import { isDatabaseConfigured } from "./database";
import * as reminders from "./reminders";
import * as service from "./service";

/** Detrás de Render, la dirección del visitante llega en un encabezado de Cloudflare que el visitante no puede cambiar. */
const visitor = (req: Request) => req.get("cf-connecting-ip") || req.ip || "desconocido";

const limit = (max: number, minutes: number) =>
  rateLimit({
    limit: max,
    windowMs: minutes * 60_000,
    keyGenerator: visitor,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    // La clave ya viene resuelta arriba.
    validate: { ip: false, keyGeneratorIpFallback: false, xForwardedForHeader: false },
    message: { error: "Demasiados pedidos seguidos. Esperá unos minutos" },
  });

const token = (req: Request) => req.get("authorization")?.match(/^Bearer (.+)$/)?.[1];

type Handler = (req: Request, player: service.Player | null) => Promise<unknown>;

const handle = (handler: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const player = await service.findPlayer(token(req));
    res.set("Cache-Control", "no-store").json((await handler(req, player)) ?? { ok: true });
  } catch (err) {
    if (err instanceof service.GroupError) res.status(err.status).json({ error: err.message });
    else next(err);
  }
};

const signedIn = (handler: (req: Request, player: service.Player) => Promise<unknown>) =>
  handle((req, player) => {
    if (!player) throw new service.GroupError(401, "Entrá con tu enlace personal para seguir");
    return handler(req, player);
  });

export function createGroupsRouter() {
  const router = Router();
  router.use((_req, res, next) => {
    if (isDatabaseConfigured()) return next();
    res.status(503).json({ error: "El Prode con amigos todavía no está activado" });
  });
  router.use(limit(300, 5), express.json({ limit: "20kb" }));

  router.get("/push/key", handle(() => reminders.publicKey()));
  router.put("/push", limit(60, 60), signedIn((req, player) => reminders.subscribe(player, req.body ?? {})));
  router.delete("/push", signedIn((req, player) => reminders.unsubscribe(player, req.body ?? {})));
  router.post("/push/remind", limit(20, 60), handle(() => reminders.sendReminders()));
  router.get("/me", signedIn((_req, player) => service.listGroups(player)));
  router.delete("/me", signedIn((_req, player) => service.deletePlayer(player)));
  router.put("/picks", signedIn((req, player) => service.savePicks(player, req.body ?? {})));
  router.post("/groups", limit(10, 60), handle((req, player) => service.createGroup(player, req.body ?? {})));
  router.get("/groups/:code/preview", handle((req) => service.previewGroup(req.params.code)));
  router.post("/groups/:code/join", limit(30, 60), handle((req, player) => service.joinGroup(player, req.params.code, req.body ?? {})));
  router.get("/groups/:code", signedIn((req, player) => service.getGroup(player, req.params.code)));
  router.put("/groups/:code/joker", signedIn((req, player) => service.chooseJoker(player, req.params.code, req.body ?? {})));
  router.put("/groups/:code/settings", signedIn((req, player) => service.changeSettings(player, req.params.code, req.body ?? {})));
  router.delete("/groups/:code", signedIn((req, player) => service.deleteGroup(player, req.params.code)));
  router.delete(
    "/groups/:code/members/:id",
    signedIn((req, player) => service.removeMember(player, req.params.code, Number(req.params.id) || 0))
  );
  return router;
}
