'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, Maximize, Music2, Pause, Play, SkipForward, Users } from 'lucide-react';
import { Logo, ProgressBar, ThemeToggle, YouTubePlayer } from '@/components';
import { fmtTime, normalizeCode, supabase, useRoom } from '@/lib';

export default function RoomPage() {
  const params = useParams();
  let raw = String(params?.code || '');
  try {
    raw = decodeURIComponent(raw);
  } catch {}
  const code = normalizeCode(raw);

  const { room, items, status, online, refresh, sendProgress } = useRoom(code, 'screen');
  const playerRef = useRef(null);
  const lastSent = useRef(0);
  const lastPlaying = useRef(null);
  const [prog, setProg] = useState({ time: 0, duration: 0 });
  const [needTap, setNeedTap] = useState(false);
  const [origin, setOrigin] = useState('');
  const [skipping, setSkipping] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const ci = room ? room.current_index : 0;
  const current = room ? items[ci] || null : null;
  const upcomingAll = room ? items.slice(ci + 1) : [];
  const waitingCount = upcomingAll.length;

  // คำนวณว่าพื้นที่คิวด้านขวาแสดงได้กี่เพลง (ตามขนาดหน้าจอจริง) → ใช้พื้นที่ให้คุ้ม
  const listRef = useRef(null);
  const [fit, setFit] = useState(8);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return undefined;
    const calc = () => {
      // จอเล็ก/แนวตั้ง: หน้าเลื่อนได้ ไม่ต้องคำนวณ
      if (!window.matchMedia('(min-width: 1024px)').matches) {
        setFit(8);
        return;
      }
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const rowH = 3.5 * rem; // h-14
      const gap = 0.5 * rem; // gap-2
      const h = el.clientHeight;
      let n = Math.floor((h + gap) / (rowH + gap));
      if (waitingCount > n) n = Math.floor((h - 1.75 * rem + gap) / (rowH + gap)); // เผื่อบรรทัด "และอีก N เพลง"
      setFit(Math.max(1, n));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    window.addEventListener('resize', calc);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', calc);
    };
  }, [status, waitingCount]);
  const upcoming = upcomingAll.slice(0, fit);

  // เก็บค่าล่าสุดสำหรับ callback ของ player
  const latest = useRef({});
  latest.current = { room, current, code };

  const advance = useCallback(async () => {
    const { room: r } = latest.current;
    if (!r || !supabase) return;
    await supabase.rpc('advance_room', { p_room_code: latest.current.code, p_from: r.current_index });
    refresh();
  }, [refresh]);

  const onError = useCallback(() => {
    // วิดีโอเล่นไม่ได้ (ห้ามฝัง/ถูกลบ) → ข้ามไปเพลงถัดไป
    setTimeout(advance, 1200);
  }, [advance]);

  const onProgress = useCallback(
    ({ time, duration, playing }) => {
      setProg({ time, duration });
      const { current: cur } = latest.current;
      const now = Date.now();
      // ส่งทุก 6 วินาที (หรือทันทีเมื่อเล่น/หยุดเปลี่ยน) — มือถือคำนวณเวลาต่อเองระหว่างนั้น
      if (cur && (now - lastSent.current > 6000 || lastPlaying.current !== playing)) {
        lastSent.current = now;
        lastPlaying.current = playing;
        sendProgress({ id: cur.id, t: time, d: duration, playing });
      }
    },
    [sendProgress]
  );

  // บันทึกประวัติ: เมื่อเพลงเริ่มเล่นบนจอใหญ่ (ฐานข้อมูลกันซ้ำให้เอง)
  const loggedRef = useRef('');
  useEffect(() => {
    const id = current?.id;
    if (!id || !room?.is_playing || !supabase) return;
    const key = `${code}:${id}`;
    if (loggedRef.current === key) return;
    loggedRef.current = key;
    supabase.rpc('log_play', { p_room_code: code, p_id: String(id) }).then(() => {}, () => {});
  }, [current?.id, room?.is_playing, code]);

  // รีเซ็ตแถบเวลาเมื่อเปลี่ยนเพลง
  useEffect(() => {
    setProg({ time: 0, duration: 0 });
    setNeedTap(false);
    lastSent.current = 0;
    lastPlaying.current = null;
  }, [current?.id]);

  async function skipNext() {
    if (skipping || !latest.current.current) return;
    setSkipping(true);
    try {
      await advance();
    } finally {
      setTimeout(() => setSkipping(false), 600);
    }
  }

  function fullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch {}
  }


  if (status === 'loading') {
    return (
      <main className="flex min-h-page items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </main>
    );
  }

  if (status === 'notfound' || status === 'error') {
    return (
      <main className="mx-auto flex min-h-page max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Logo size="md" />
        <p className="text-lg">
          {status === 'notfound' ? `ไม่พบห้อง "${code}" หรือห้องถูกปิดใช้งาน` : 'เชื่อมต่อฐานข้อมูลไม่ได้'}
        </p>
        <Link href="/" className="btn-accent">
          กลับหน้าแรก
        </Link>
      </main>
    );
  }

  const requestUrl = `${origin}/list?room=${encodeURIComponent(code)}`;
  const isPlaying = room.is_playing;

  return (
    <main className="mx-auto grid min-h-page max-w-[2200px] gap-4 p-3 sm:p-5 lg:h-page lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:overflow-hidden">
      {/* ---------- ซ้าย: เครื่องเล่น ---------- */}
      <section className="flex min-h-0 min-w-0 flex-col gap-4">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <span className="text-mute">/</span>
            <h1 className="truncate text-base font-medium sm:text-lg">{room.name || room.code}</h1>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              onClick={skipNext}
              disabled={!current || skipping}
              className="btn-ghost !px-3 !py-2"
              aria-label="เพลงถัดไป"
              title="เพลงถัดไป"
            >
              <SkipForward className="h-4 w-4" />
              <span className="hidden sm:inline">เพลงถัดไป</span>
            </button>
            <button onClick={fullscreen} className="btn-ghost !px-3 !py-2" aria-label="เต็มจอ" title="เต็มจอ">
              <Maximize className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-line bg-black">
          <YouTubePlayer
            ref={playerRef}
            videoId={current?.youtube_id || null}
            playKey={current?.id || 'none'}
            playing={isPlaying}
            onEnded={advance}
            onError={onError}
            onProgress={onProgress}
            onNeedInteraction={setNeedTap}
          />

          {!current && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card text-center">
              <Music2 className="h-12 w-12 text-accent" />
              <p className="text-xl font-medium">ยังไม่มีเพลงในคิว</p>
              <p className="text-sm text-mute">สแกน QR Code ด้านข้างเพื่อขอเพลง</p>
            </div>
          )}

          {current && !isPlaying && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60">
              <div className="flex items-center gap-3 rounded-full border border-accent/50 bg-ink/80 px-6 py-3 text-accent">
                <Pause className="h-6 w-6" /> หยุดชั่วคราว
              </div>
            </div>
          )}

          {current && isPlaying && needTap && (
            <button
              onClick={() => {
                playerRef.current?.play();
                setNeedTap(false);
              }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/85 text-accent"
            >
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-accent text-on-accent">
                <Play className="h-9 w-9 translate-x-0.5" />
              </span>
              <span className="text-lg font-medium text-fg">แตะเพื่อเริ่มเล่น</span>
              <span className="text-xs text-mute">(เบราว์เซอร์ต้องการให้แตะ 1 ครั้งก่อนเล่นอัตโนมัติ)</span>
            </button>
          )}
        </div>

        <div className="space-y-3 px-1">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs tracking-wide text-accent">กำลังเล่น</p>
              <h2 className="mt-1 line-clamp-2 text-xl font-semibold leading-snug text-fg sm:text-2xl lg:text-3xl">
                {current ? current.title : '—'}
              </h2>
              <p className="mt-1 text-sm text-mute sm:text-base">
                {current ? `ขอโดย ${current.requested_by}` : 'รอเพลงแรก'}
              </p>
            </div>
            {current && (
              <div className="shrink-0 text-right text-sm tabular-nums text-mute">
                {fmtTime(prog.time)} / {fmtTime(prog.duration)}
              </div>
            )}
          </div>
          <ProgressBar value={prog.time} max={prog.duration} />
        </div>
      </section>

      {/* ---------- ขวา: QR + คิว ---------- */}
      <aside className="flex min-h-0 min-w-0 flex-col gap-4">
        <div className="card flex shrink-0 flex-col items-center p-3 text-center lg:p-4">
          <div className="w-full max-w-[260px] rounded-xl bg-white p-2 lg:max-w-[min(100%,40vh)]">
            {origin ? (
              <QRCodeSVG value={requestUrl} size={256} level="M" bgColor="#FFFFFF" fgColor="#000000" style={{ width: '100%', height: 'auto' }} />
            ) : (
              <div className="aspect-square w-full" />
            )}
          </div>
          <p className="mt-3 text-base font-semibold text-fg lg:text-lg">สแกนเพื่อเพิ่มเพลงเข้าคิว</p>
          <p className="mt-1 text-sm text-mute">
            หรือเข้าที่ <span className="text-accent">/list</span> แล้วใส่รหัสห้อง
          </p>
          <p className="mt-2 rounded-lg border border-line px-3 py-1 text-sm tracking-widest text-accent">{room.code}</p>
          {!room.accepting_requests && (
            <p className="mt-3 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent">
              ห้องปิดรับเพลงชั่วคราว
            </p>
          )}
        </div>

        <div className="card flex min-h-0 flex-1 flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">คิวเพลงถัดไป</h3>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-mute">
              <Users className="h-3.5 w-3.5 text-accent" />
              ออนไลน์ <b className="text-fg">{online}</b>
            </span>
          </div>

          <div ref={listRef} className="min-h-0 flex-1 overflow-hidden">
            {upcoming.length === 0 ? (
              <p className="py-6 text-center text-sm text-mute">ยังไม่มีเพลงถัดไป</p>
            ) : (
              <ol className="space-y-2">
                {upcoming.map((it, i) => (
                  <li key={it.id} className="flex h-14 items-center gap-3 rounded-xl border border-line bg-ink/60 px-2">
                    <span className="w-6 shrink-0 text-center text-lg font-semibold text-accent">{i + 1}</span>
                    {it.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.thumbnail} alt="" className="h-10 w-[72px] shrink-0 rounded-md object-cover" />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{it.title}</p>
                      <p className="truncate text-xs text-mute">ขอโดย {it.requested_by}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {waitingCount > upcoming.length && (
              <p className="mt-3 text-center text-xs text-mute">และอีก {waitingCount - upcoming.length} เพลง</p>
            )}
          </div>
        </div>
      </aside>
    </main>
  );
}
