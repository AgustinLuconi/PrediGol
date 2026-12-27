/**
 * Marca: una cancha con los cuadros de la matriz de marcadores. En la franja del
 * medio se lee local (azul), empate (gris) y visita (rojo). El archivo suelto
 * está en public/logo.svg.
 */
export default function Logo() {
  return (
    <svg viewBox="0 0 120 120" className="h-8 w-8 shrink-0" aria-hidden>
      <path className="fill-local" d="M0 40H40V80H80V120H10A10 10 0 0 1 0 110z" />
      <path className="fill-visita" d="M40 0H110A10 10 0 0 1 120 10V80H80V40H40z" />
      <path
        className="fill-empate"
        d="M10 0H40V40H0V10A10 10 0 0 1 10 0zM40 40h40v40H40zM80 80h40v30a10 10 0 0 1 -10 10H80z"
      />
      {/* Líneas algo más gruesas que en logo.svg, para que se lean a este tamaño. */}
      <g fill="none" stroke="#fff" strokeWidth="6.5">
        <path d="M60 0V43M60 77V120M0 43H19V77H0M120 43H101V77H120" />
        <circle cx="60" cy="60" r="17" />
      </g>
    </svg>
  );
}
