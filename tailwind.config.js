/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#090A0F',
        card: '#12141D',
        line: '#1F2937',
        // ชื่อ class ยังเป็น gold เพื่อไม่ต้องแก้ทุกหน้า แต่ตอนนี้เป็นโทนฟ้าน้ำแข็ง (เย็น)
        gold: { DEFAULT: '#38BDF8', dark: '#0EA5E9' },
        mute: '#9CA3AF',
      },
      minHeight: { page: 'calc(100vh - 2.25rem)' },
      height: { page: 'calc(100vh - 2.25rem)' },
      fontFamily: {
        sans: ['var(--font-prompt)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
