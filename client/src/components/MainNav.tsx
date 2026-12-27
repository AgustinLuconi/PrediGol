import { Route, href } from "../hooks/useRoute";

const ICONS = {
  inicio: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  competicion: "M7 4h10v2h3v3a4 4 0 0 1-4 4 5 5 0 0 1-3 2v3h3v2H8v-2h3v-3a5 5 0 0 1-3-2 4 4 0 0 1-4-4V6h3z",
  simulador: "M7 4l13 8-13 8z",
  prode: "M5 3h14v18H5zM8.500 12l2.500 2.500 5-5",
};

interface Props {
  route: Route;
  league: string;
}

/** Barra inferior en el celular; enlaces en la cabecera en pantallas más anchas. */
export default function MainNav({ route, league, bottom }: Props & { bottom?: boolean }) {
  const items: { screen: keyof typeof ICONS; label: string; to: Route }[] = [
    { screen: "inicio", label: "Inicio", to: { screen: "inicio" } },
    { screen: "competicion", label: "Competiciones", to: { screen: "competicion", league, tab: "partidos" } },
    { screen: "simulador", label: "Simulador", to: { screen: "simulador", league } },
    { screen: "prode", label: "Prode", to: { screen: "prode", league } },
  ];
  const current =
    route.screen === "equipo"
      ? "competicion"
      : ["grupos", "grupo", "entrar"].includes(route.screen)
        ? "prode"
        : route.screen;

  if (bottom) {
    return (
      <nav aria-label="Principal" className="fija-abajo fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-linea bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((item) => (
          <a
            key={item.screen}
            href={href(item.to)}
            aria-current={current === item.screen ? "page" : undefined}
            className={`flex h-[60px] flex-col items-center justify-center gap-1 text-[12px] font-semibold focus-visible:-outline-offset-2 ${
              current === item.screen ? "text-tinta" : "text-suave"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill={current === item.screen && item.screen !== "prode" ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.800"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={ICONS[item.screen]} />
            </svg>
            {item.label}
          </a>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Principal" className="hidden h-full items-stretch gap-7 md:flex">
      {items.map((item) => (
        <a
          key={item.screen}
          href={href(item.to)}
          aria-current={current === item.screen ? "page" : undefined}
          className={`flex items-center border-b-[3px] pt-[3px] text-[15px] font-semibold transition-colors ${
            current === item.screen ? "border-tinta" : "border-transparent text-suave hover:text-tinta"
          }`}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
