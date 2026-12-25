/** Los colores apuntan a variables CSS (ver src/index.css), que cambian según el tema. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        fondo: token("fondo"),
        panel: token("panel"),
        linea: token("linea"),
        tinta: token("tinta"),
        suave: token("suave"),
        // Colores de datos: se usan solo para local / empate / visitante.
        local: { DEFAULT: token("local"), texto: token("local-texto") },
        empate: { DEFAULT: token("empate") },
        visita: { DEFAULT: token("visita"), texto: token("visita-texto") },
      },
      fontFamily: {
        sans: ['"Archivo Variable"', "Archivo", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
