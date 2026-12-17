/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#090A0F',
        card: '#12141D',
        line: '#1F2937',
        gold: { DEFAULT: '#FACC15', dark: '#EAB308' },
        mute: '#9CA3AF',
      },
      fontFamily: {
        sans: ['var(--font-prompt)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
