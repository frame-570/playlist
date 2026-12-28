'use client';

import Link from 'next/link';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

// ===================== StarBackground =====================
// พื้นหลังเรียบ + จุดเล็กๆ จางๆ ไม่กี่จุด (โหมดมืดเท่านั้น) — ตำแหน่งคงที่จาก seed → ไม่เกิด hydration mismatch

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DOTS = (() => {
  const rand = mulberry32(20261216);
  const list = [];
  const cols = 5;
  const rows = 3;
  for (let i = 0; i < 14; i += 1) {
    const c = i % cols;
    const r = Math.floor(i / cols) % rows;
    list.push({
      left: ((c + 0.15 + rand() * 0.7) / cols) * 100,
      top: ((r + 0.15 + rand() * 0.7) / rows) * 100,
      size: 2 + Math.round(rand() * 2), // 2-4px
      opacity: 0.18 + rand() * 0.3,
    });
  }
  return list;
})();

export function StarBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-ink">
      <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: 'var(--dots)' }}>
        {DOTS.map((d, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-accent"
            style={{ left: `${d.left}%`, top: `${d.top}%`, width: d.size, height: d.size, opacity: d.opacity }}
          />
        ))}
      </div>
    </div>
  );
}

// ===================== Logo =====================

function VinylMark({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="6.6" stroke="currentColor" strokeWidth="1.2" opacity="0.35" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

export function Logo({ size = 'md', href }) {
  const sizes = {
    sm: 'text-xl',
    md: 'text-3xl',
    lg: 'text-5xl sm:text-6xl',
  };
  const inner = (
    <span className={`inline-flex items-center gap-2 font-medium tracking-tight ${sizes[size] || sizes.md}`}>
      <VinylMark
        className={`h-[0.85em] w-[0.85em] shrink-0 text-accent ${size === 'lg' ? 'motion-safe:animate-[spin_12s_linear_infinite]' : ''}`}
      />
      <span>
        <span className="text-fg">play</span>
        <span className="text-accent">list</span>
      </span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label="playlist">
      {inner}
    </Link>
  ) : (
    inner
  );
}

// ===================== ThemeToggle (สวิตช์ พระอาทิตย์/พระจันทร์) =====================
// ภาพและอนิเมชันคุมด้วย CSS จาก <html data-theme> (ดู globals.css) จึงไม่กะพริบตอนโหลดหน้า
export function ThemeToggle({ className = '' }) {
  const [dark, setDark] = useState(true);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme !== 'light');
  }, []);

  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.classList.add('theme-anim');
    root.dataset.theme = next;
    setDark(next === 'dark');
    try {
      localStorage.setItem('playlist_theme', next);
    } catch {}
    setTimeout(() => root.classList.remove('theme-anim'), 700);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="สลับโหมดมืด / สว่าง"
      title={dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
      onClick={toggle}
      className={`theme-toggle ${className}`}
    >
      <span className="tt-sky" />
      {/* ดาว (โหมดมืด) */}
      <span className="tt-star" style={{ left: '14%', top: '26%', width: 3, height: 3 }} />
      <span className="tt-star" style={{ left: '30%', top: '58%', width: 2, height: 2 }} />
      <span className="tt-star" style={{ left: '40%', top: '22%', width: 2, height: 2 }} />
      <span className="tt-star" style={{ left: '22%', top: '72%', width: 2, height: 2 }} />
      {/* เมฆ (โหมดสว่าง) */}
      <span className="tt-cloud" style={{ right: '12%', top: '52%', width: '1.1rem', height: '0.5rem' }} />
      <span className="tt-cloud" style={{ right: '26%', top: '62%', width: '0.8rem', height: '0.4rem' }} />
      <span className="tt-cloud" style={{ right: '6%', top: '24%', width: '0.7rem', height: '0.35rem' }} />
      {/* พระอาทิตย์ / พระจันทร์ */}
      <span className="tt-knob">
        <span className="tt-crater" style={{ left: '55%', top: '22%', width: '28%', height: '28%' }} />
        <span className="tt-crater" style={{ left: '24%', top: '52%', width: '22%', height: '22%' }} />
        <span className="tt-crater" style={{ left: '58%', top: '60%', width: '14%', height: '14%' }} />
      </span>
    </button>
  );
}

// ===================== ProgressBar =====================
export function ProgressBar({ value = 0, max = 0, className = '' }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-line ${className}`}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-linear" style={{ width: `${pct}%` }} />
    </div>
  );
}

// ===================== YouTubePlayer =====================


let apiPromise = null;

function loadYouTubeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === 'function') prev();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

/**
 * props:
 *  videoId, playKey  – วิดีโอที่จะเล่น (playKey เปลี่ยน = โหลดใหม่ แม้ videoId เดิม)
 *  playing           – true เล่น / false หยุดชั่วคราว
 *  onEnded, onError, onProgress({time,duration,playing}), onNeedInteraction(bool)
 */
export const YouTubePlayer = forwardRef(function YouTubePlayer(
  { videoId, playKey, playing, onEnded, onError, onProgress, onNeedInteraction },
  ref
) {
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const [ready, setReady] = useState(false);

  // เก็บค่าล่าสุดไว้ใน ref เพื่อไม่ให้ callback ของ YouTube ใช้ค่าเก่า
  const live = useRef({});
  live.current = { videoId, playing, onEnded, onError, onProgress, onNeedInteraction };
  const blockTimer = useRef(null);

  useImperativeHandle(ref, () => ({
    play() {
      try {
        playerRef.current?.playVideo();
      } catch {}
    },
  }));

  // สร้าง player ครั้งเดียว
  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;

    loadYouTubeApi().then((YT) => {
      if (cancelled || !host) return;
      const el = document.createElement('div');
      host.appendChild(el);
      playerRef.current = new YT.Player(el, {
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          iv_load_policy: 3,
          disablekb: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            if (!cancelled) setReady(true);
          },
          onStateChange: (e) => {
            const L = live.current;
            if (e.data === 1) {
              // PLAYING
              clearTimeout(blockTimer.current);
              L.onNeedInteraction?.(false);
              if (!L.playing) {
                try {
                  e.target.pauseVideo();
                } catch {}
              }
            } else if (e.data === 0) {
              // ENDED
              L.onEnded?.();
            }
          },
          onError: () => {
            live.current.onError?.();
          },
        },
      });
    });

    return () => {
      cancelled = true;
      clearTimeout(blockTimer.current);
      try {
        playerRef.current?.destroy();
      } catch {}
      playerRef.current = null;
      setReady(false);
      if (host) host.innerHTML = '';
    };
  }, []);

  // โหลดวิดีโอใหม่
  useEffect(() => {
    const p = playerRef.current;
    if (!ready || !p) return undefined;
    clearTimeout(blockTimer.current);

    if (!videoId) {
      try {
        p.stopVideo();
      } catch {}
      live.current.onNeedInteraction?.(false);
      return undefined;
    }

    try {
      p.loadVideoById(videoId);
    } catch {}

    // ถ้าเบราว์เซอร์บล็อก autoplay → ขอให้ผู้ใช้แตะ 1 ครั้ง
    blockTimer.current = setTimeout(() => {
      try {
        const st = p.getPlayerState();
        if (live.current.playing && live.current.videoId && st !== 1 && st !== 3) {
          live.current.onNeedInteraction?.(true);
        }
      } catch {}
    }, 3000);

    return () => clearTimeout(blockTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, ready]);

  // เล่น/หยุดชั่วคราว
  useEffect(() => {
    const p = playerRef.current;
    if (!ready || !p || !videoId) return;
    try {
      if (playing) p.playVideo();
      else p.pauseVideo();
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, ready]);

  // รายงานเวลาเล่น
  useEffect(() => {
    if (!ready) return undefined;
    const t = setInterval(() => {
      const p = playerRef.current;
      const L = live.current;
      if (!p || !L.videoId) return;
      try {
        L.onProgress?.({
          time: p.getCurrentTime() || 0,
          duration: p.getDuration() || 0,
          playing: p.getPlayerState() === 1,
        });
      } catch {}
    }, 500);
    return () => clearInterval(t);
  }, [ready]);

  return <div ref={hostRef} className="absolute inset-0 h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />;
});
