/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        komaru: {
          bg: 'rgb(var(--komaru-bg-rgb) / <alpha-value>)',
          card: 'rgb(var(--komaru-card-rgb) / <alpha-value>)',
          border: 'rgb(var(--komaru-border-rgb) / <alpha-value>)',
          accent: 'rgb(var(--komaru-accent-rgb) / <alpha-value>)',
          accentHover: 'rgb(var(--komaru-accent-hover-rgb) / <alpha-value>)',
          accentLight: 'rgb(var(--komaru-accent-light-rgb) / <alpha-value>)',
          accentDark: 'rgb(var(--komaru-accent-dark-rgb) / <alpha-value>)',
          text: 'rgb(var(--komaru-text-rgb) / <alpha-value>)',
          textMuted: 'rgb(var(--komaru-text-muted-rgb) / <alpha-value>)',
          textDim: 'rgb(var(--komaru-text-dim-rgb) / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
}