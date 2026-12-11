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
          // Dark theme (default)
          bg: '#0B0D10',
          card: '#14181F',
          border: '#1E293B',
          accent: '#00B4D8',
          accentHover: '#90E0EF',
          accentLight: '#E0F2FE',
          accentDark: '#0284C7',
          text: '#FFFFFF',
          textMuted: '#94A3B8',
          textDim: '#64748B',
        },
      },
    },
  },
  plugins: [],
}