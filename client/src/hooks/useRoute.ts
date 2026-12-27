import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "./useMediaQuery";

export type Tab = "partidos" | "tabla" | "resultados" | "goleadores" | "equipos";

export type Route =
  | { screen: "inicio" }
  | { screen: "modelo" }
  | { screen: "simulador"; league?: string; home?: number; away?: number }
  | { screen: "prode"; league?: string }
  | { screen: "grupos" }
  | { screen: "grupo"; code: string }
  | { screen: "entrar"; token: string }
  | { screen: "equipo"; league: string; team: number }
  | { screen: "competicion"; league: string; tab: Tab; match?: number };

/** Cada pantalla tiene su dirección: se puede compartir, guardar y volver atrás. */
export function href(route: Route): string {
  switch (route.screen) {
    case "inicio":
    case "modelo":
    case "grupos":
      return `#${route.screen}`;
    case "simulador":
      return ["#simulador", route.league, route.home, route.away].filter((p) => p !== undefined).join("-");
    case "prode":
      return route.league ? `#prode-${route.league}` : "#prode";
    case "grupo":
      return `#grupo-${route.code}`;
    case "entrar":
      return `#entrar-${route.token}`;
    case "equipo":
      return `#equipo-${route.league}-${route.team}`;
    case "competicion":
      if (route.match !== undefined) return `#partido-${route.league}-${route.match}`;
      return route.tab === "partidos" ? `#${route.league}` : `#${route.league}-${route.tab}`;
  }
}

function parse(hash: string): Route {
  if (!hash || hash === "inicio") return { screen: "inicio" };
  if (hash === "modelo" || hash === "grupos") return { screen: hash };
  let m = hash.match(/^simulador(?:-(.+?))?(?:-(\d+))?(?:-(\d+))?$/);
  if (m) return { screen: "simulador", league: m[1], home: toId(m[2]), away: toId(m[3]) };
  m = hash.match(/^prode(?:-(.+))?$/);
  if (m) return { screen: "prode", league: m[1] };
  m = hash.match(/^grupo-([a-z0-9]+)$/i);
  if (m) return { screen: "grupo", code: m[1].toLowerCase() };
  m = hash.match(/^entrar-([\w-]+)$/);
  if (m) return { screen: "entrar", token: m[1] };
  m = hash.match(/^equipo-(.+)-(\d+)$/);
  if (m) return { screen: "equipo", league: m[1], team: Number(m[2]) };
  m = hash.match(/^partido-(.+)-(\d+)$/);
  if (m) return { screen: "competicion", league: m[1], tab: "partidos", match: Number(m[2]) };
  m = hash.match(/^(.+)-(equipos|resultados|tabla|goleadores)$/);
  if (m) return { screen: "competicion", league: m[1], tab: m[2] as Tab };
  return { screen: "competicion", league: hash, tab: "partidos" };
}

const toId = (text?: string) => (text === undefined ? undefined : Number(text));
const read = () => parse(window.location.hash.slice(1));

export function navigate(route: Route, options: { replace?: boolean } = {}) {
  if (options.replace) window.location.replace(href(route));
  else window.location.hash = href(route).slice(1);
}

type TransitionDocument = Document & { startViewTransition?: (update: () => void) => unknown };

export function useRoute(): Route {
  const [route, setRoute] = useState(read);

  useEffect(() => {
    let screen = read().screen;
    const update = () => {
      const next = read();
      const changed = next.screen !== screen;
      screen = next.screen;
      const apply = () => {
        flushSync(() => setRoute(next));
        if (changed || next.screen === "equipo") window.scrollTo(0, 0);
      };
      const doc = document as TransitionDocument;
      if (changed && doc.startViewTransition && !prefersReducedMotion()) doc.startViewTransition(apply);
      else apply();
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  return route;
}
