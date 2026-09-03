/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FAF8F5',
          100: '#F4F1EB',
          200: '#EBE7DF',
          300: '#DDD8CE',
        },
        chexy: {
          purple: '#7C3AED',
          hoverPurple: '#6D28D9',
          lightPurple: '#F3E8FF',
          lavender: '#E9D5FF',
          mint: '#D1FAE5',
          amber: '#FEF3C7',
        },
        ws: {
          charcoal: '#0F172A',
          slate: '#1E293B',
          muted: '#64748B',
          lightMuted: '#94A3B8',
          green: '#16A34A',
          lightGreen: '#DCFCE7',
          red: '#DC2626',
          lightRed: '#FEE2E2',
          card: '#FFFFFF',
          border: '#E2E8F0',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      }
    },
  },
  plugins: [],
}

