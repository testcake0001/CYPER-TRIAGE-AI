/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: '#050914',
          surface: '#0b1222',
          panel: '#101a30',
          border: '#1c2b4a',
          blue: '#3b82f6',
          cyan: '#0ea5e9',
          text: '#e2e8f0',
          muted: '#8b9dc3',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
