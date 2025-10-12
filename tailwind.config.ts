import type { Config } from 'tailwindcss'

export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#0E0E0E",
        indigo: {
          DEFAULT: "#4F46E5"
        }
      }
    },
  },
  plugins: [],
} satisfies Config
