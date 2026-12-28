/** @type {import('tailwindcss').Config} */
// สีทั้งหมดอ่านจากตัวแปร CSS (กำหนดใน src/app/globals.css) เพื่อสลับโหมดสว่าง/มืดได้
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: v('ink'), // พื้นหลังหลัก
        card: v('card'), // พื้นผิวการ์ด
        line: v('line'), // เส้นขอบ
        fg: v('fg'), // ตัวอักษรหลัก
        mute: v('mute'), // ตัวอักษรรอง
        accent: { DEFAULT: v('accent'), dark: v('accent-dark') }, // สีเน้น (มิ้นต์)
        'on-accent': v('on-accent'), // ตัวอักษรบนปุ่มสีเน้น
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
