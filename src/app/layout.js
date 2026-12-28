import { Prompt } from 'next/font/google';
import './globals.css';
import { StarBackground } from '@/components';

const prompt = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-prompt',
  display: 'swap',
});

export const metadata = {
  title: 'playlist — ขอเพลงขึ้นจอใหญ่',
  description: 'ระบบขอเพลงและเล่นวิดีโอ YouTube แบบ Real-time Jukebox',
};

export const viewport = {
  themeColor: '#15171C',
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
};

// ตั้งธีมก่อนหน้าเว็บแสดงผล (กันภาพกะพริบ): ค่าเริ่มต้น = มืด, ถ้าเคยเลือกสว่างไว้จะจำค่าไว้
const themeScript = `(function(){try{var t=localStorage.getItem('playlist_theme');document.documentElement.dataset.theme=t==='light'?'light':'dark';}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="th" className={prompt.variable} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-ink font-sans text-fg">
        <StarBackground />
        <div className="relative z-10">
          {children}
          <footer className="flex h-9 w-full items-center justify-center px-3 text-center text-[11px] leading-tight text-mute sm:text-xs">
            © 2026 STARLIVE OFFICIAL — พัฒนาโดย STARLIVE OFFICIAL
          </footer>
        </div>
      </body>
    </html>
  );
}
