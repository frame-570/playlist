'use client';

import Link from 'next/link';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

// ===================== StarBackground =====================
// พื้นหลังมืดสนิท + ดวงดาวเหลืองมินิมอล ~20 ดวง (ตำแหน่งคงที่จาก seed → ไม่เกิด hydration mismatch)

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

const STARS = (() => {
  const rand = mulberry32(20261216);
  const list = [];
  const COUNT = 20;
  // แบ่งหน้าจอเป็นช่อง 5x4 แล้วสุ่มในช่อง → กระจายห่างๆ ไม่กระจุก
  const cols = 5;
  const rows = 4;
  for (let i = 0; i < COUNT; i += 1) {
    const c = i % cols;
    const r = Math.floor(i / cols) % rows;
    list.push({
      left: ((c + 0.15 + rand() * 0.7) / cols) * 100,
      top: ((r + 0.15 + rand() * 0.7) / rows) * 100,
      size: 5 + Math.round(rand() * 9), // 5-14px
      twinkle: rand() > 0.45,
      dur: 3 + rand() * 4,
      delay: rand() * 4,
      opacity: 0.35 + rand() * 0.55,
      round: rand() > 0.6,
    });
  }
  return list;
})();

const STAR_PATH = 'M12 1.5l2.5 7.6L22 12l-7.5 2.9L12 22.5l-2.5-7.6L2 12l7.5-2.9z';

export function StarBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-ink">
      {STARS.map((s, i) =>
        s.round ? (
          <span
            key={i}
            className={`absolute rounded-full bg-gold ${s.twinkle ? 'star-twinkle' : ''}`}
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: Math.max(2, s.size / 3),
              height: Math.max(2, s.size / 3),
              opacity: s.opacity,
              '--dur': `${s.dur}s`,
              '--delay': `${s.delay}s`,
            }}
          />
        ) : (
          <svg
            key={i}
            viewBox="0 0 24 24"
            className={`absolute ${s.twinkle ? 'star-twinkle' : ''}`}
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              opacity: s.opacity,
              '--dur': `${s.dur}s`,
              '--delay': `${s.delay}s`,
            }}
          >
            <path d={STAR_PATH} fill={i % 3 === 0 ? '#EAB308' : '#FACC15'} />
          </svg>
        )
      )}
    </div>
  );
}

// ===================== Logo =====================

export function Logo({ size = 'md', href }) {
  const sizes = {
    sm: 'text-xl',
    md: 'text-3xl',
    lg: 'text-5xl sm:text-6xl',
  };
  const inner = (
    <span className={`font-semibold tracking-tight ${sizes[size] || sizes.md}`}>
      <span className="text-white">play</span>
      <span className="text-gold">list</span>
      <span className="ml-1 inline-block align-top text-gold" style={{ fontSize: '0.4em' }}>
        ✦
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

// ===================== ProgressBar =====================
export function ProgressBar({ value = 0, max = 0, className = '' }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-line ${className}`}>
      <div className="h-full rounded-full bg-gold transition-[width] duration-500 ease-linear" style={{ width: `${pct}%` }} />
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

