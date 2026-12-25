/** Marca: la matriz de marcadores en miniatura (gana local, empate, gana visitante). */
export default function Logo() {
  return (
    <svg viewBox="0 0 30 30" className="h-7 w-7" aria-hidden>
      <path className="fill-local" d="M0 10h10v20H0zM10 20h10v10H10z" />
      <path className="fill-visita" d="M10 0h20v20H20V10H10z" />
      <path className="fill-empate" d="M0 0h10v10H0zM10 10h10v10H10zM20 20h10v10H20z" />
    </svg>
  );
}
