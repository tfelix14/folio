/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        serif: ['"Newsreader"', 'Charter', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      colors: {
        apple: {
          canvas: '#F5F5F7',
          ink: '#1D1D1F',
          secondary: '#86868B',
          border: 'rgba(0, 0, 0, 0.07)',
        },
      },
    },
  },
  plugins: [],
}
