import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#141414',
        surface: '#181818',
        elevated: '#2F2F2F',
        primary: '#E50914',
        hover: '#F40612',
        text: '#FFFFFF',
        muted: '#B3B3B3',
      },
      fontFamily: { sans: ['system-ui', 'Segoe UI', 'Noto Sans', 'sans-serif'] },
      transitionDuration: { 300: '300ms' },
    },
  },
  plugins: [],
} satisfies Config
