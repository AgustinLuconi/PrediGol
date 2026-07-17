/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        pitch: {
          50: "#eefbf3",
          100: "#d5f5e0",
          200: "#aeeac7",
          300: "#78d9a8",
          400: "#43c186",
          500: "#22a76c",
          600: "#158657",
          700: "#126a48",
          800: "#12543b",
          900: "#0f4633",
          950: "#07271c",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
