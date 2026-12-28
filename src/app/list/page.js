'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Loader2, LogIn, Music2, RefreshCw, Search, Send, Star, Trash2, X } from 'lucide-react';
import { Logo, ProgressBar, ThemeToggle } from '@/components';
import {
  cn,
  fmtTime,
  getDeviceId,
  getLastRoom,
  getSavedName,
  normalizeCode,
  saveLastRoom,
  saveName,
  supabase,
  useRoom,
} from '@/lib';

const ERROR_TEXT = {
  ROOM_NOT_FOUND: 'ไม่พบห้อง หรือห้องถูกปิดใช้งาน',
  ROOM_CLOSED: 'ห้องปิดรับเพลงชั่วคราว',
  DUPLICATE: 'เพลงนี้อยู่ในคิวแล้ว',
  LIMIT_REACHED: 'คุณขอเพลงครบจำนวนที่กำหนดแล้ว รอให้เพลงของคุณเล่นก่อนนะ',
  INVALID_SONG: 'ข้อมูลเพลงไม่ถูกต้อง',
  NOT_ALLOWED: 'แก้ไขได้เฉพาะเพลงของคุณที่ยังไม่ได้เล่นเท่านั้น',
  ALREADY_PLAYED: 'เพลงนี้เล่นไปแล้วหรือกำลังเล่นอยู่ แก้ไขไม่ได้แล้ว',
};

function translateError(message = '') {
  for (const key of Object.keys(ERROR_TEXT)) {
    if (message.includes(key)) return ERROR_TEXT[key];
  }
  return 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง (ถ้าเพิ่งเพิ่มระบบแก้เพลง ให้ตรวจว่ารันไฟล์ history.sql แล้ว)';
}

export default function ListPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-page items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-accent" />
        </main>
      }
    >
      <ListInner />
    </Suspense>
  );
}

function ListInner() {
  const sp = useSearchParams();
  const roomParam = normalizeCode(sp.get('room') || '');
  return roomParam ? <RoomView code={roomParam} /> : <JoinView />;
}

/* ------------------------- กรอกรหัสห้อง ------------------------- */
function JoinView() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCode(getLastRoom());
  }, []);

  async function submit(e) {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!c) return setError('กรุณากรอกรหัสห้อง');
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase
      .from('rooms')
      .select('code,is_active')
      .eq('code', c)
      .maybeSingle();
    setBusy(false);
    if (err) return setError('เชื่อมต่อฐานข้อมูลไม่ได้ ลองใหม่อีกครั้ง');
    if (!data || !data.is_active) return setError(`ไม่พบห้อง "${c}" หรือห้องปิดใช้งาน`);
    saveLastRoom(c);
    router.replace(`/list?room=${encodeURIComponent(c)}`);
  }

  return (
    <main className="mx-auto flex min-h-page w-full max-w-md flex-col items-center justify-center px-5 py-10">
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      <Logo size="lg" />
      <p className="mt-3 text-sm text-mute">ใส่รหัสห้องเพื่อขอเพลง</p>
      <form onSubmit={submit} className="card mt-8 w-full space-y-4 p-5">
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError('');
          }}
          placeholder="รหัสห้อง"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={20}
          className="input-field text-center text-lg font-medium tracking-widest"
        />
        {error && (
          <p role="alert" className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn-accent w-full text-lg">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />}
          เข้าห้อง
        </button>
      </form>
    </main>
  );
}

/* ------------------------- หน้าขอเพลง ------------------------- */
function RoomView({ code }) {
  const { room, items, status, progress, refresh } = useRoom(code, 'phone');

  const [deviceId, setDeviceId] = useState('');
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [selected, setSelected] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [replacing, setReplacing] = useState(null); // เพลงของเราที่กำลังจะเปลี่ยน
  const searchRef = useRef(null);
  const [toast, setToast] = useState(null); // {type:'ok'|'err', text}
  const [now, setNow] = useState(Date.now());
  const cache = useRef(new Map());
  const reqId = useRef(0);

  useEffect(() => {
    setDeviceId(getDeviceId());
    setName(getSavedName());
    saveLastRoom(code);
  }, [code]);

  // ตัวจับเวลาเพื่อให้แถบเวลาเดินลื่น
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function runSearch(q) {
    const text = q.trim();
    if (text.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError('');
      return;
    }
    if (cache.current.has(text)) {
      setResults(cache.current.get(text));
      setSearching(false);
      setSearchError('');
      return;
    }
    const id = ++reqId.current;
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(text)}`);
      const data = await res.json();
      if (id !== reqId.current) return;
      if (!res.ok) throw new Error('fail');
      cache.current.set(text, data.results || []);
      setResults(data.results || []);
    } catch {
      if (id !== reqId.current) return;
      setResults([]);
      setSearchError('ค้นหาไม่สำเร็จ ลองใหม่ หรือวางลิงก์ YouTube แทน');
    } finally {
      if (id === reqId.current) setSearching(false);
    }
  }

  // ค้นหาอัตโนมัติหลังหยุดพิมพ์ 1 วินาที (ประหยัดโควตา YouTube)
  useEffect(() => {
    const t = setTimeout(() => runSearch(query), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function submit() {
    if (!selected || !room) return;
    const song = {
      p_youtube_id: selected.youtube_id,
      p_title: selected.title,
      p_thumbnail: selected.thumbnail || '',
      p_duration: selected.duration || '',
    };

    // ----- โหมดเปลี่ยนเพลง (เฉพาะเพลงของตัวเองที่ยังไม่ได้เล่น) -----
    if (replacing) {
      setSubmitting(true);
      const { error } = await supabase.rpc('replace_my_song', {
        p_room_code: code,
        p_id: String(replacing.id),
        p_device_id: deviceId,
        ...song,
      });
      setSubmitting(false);
      if (error) {
        setToast({ type: 'err', text: translateError(error.message) });
        return;
      }
      setToast({ type: 'ok', text: 'เปลี่ยนเพลงแล้ว 🎶' });
      setReplacing(null);
      setSelected(null);
      setQuery('');
      setResults([]);
      refresh();
      return;
    }

    const trimmed = name.trim();
    if (!trimmed) {
      setToast({ type: 'err', text: 'กรุณากรอกชื่อผู้ขอเพลง' });
      return;
    }
    setSubmitting(true);
    saveName(trimmed);
    const { error } = await supabase.rpc('add_song', {
      p_room_code: code,
      ...song,
      p_requested_by: trimmed,
      p_device_id: deviceId,
    });
    setSubmitting(false);
    if (error) {
      setToast({ type: 'err', text: translateError(error.message) });
      return;
    }
    setToast({ type: 'ok', text: 'เพิ่มเพลงเข้าคิวแล้ว 🎶' });
    setSelected(null);
    setQuery('');
    setResults([]);
    refresh();
  }

  // ลบเพลงของตัวเองออกจากคิว (ถังขยะ)
  async function removeMine(it) {
    if (!window.confirm(`ลบเพลง "${it.title}" ออกจากคิว?`)) return;
    const { error } = await supabase.rpc('remove_my_song', {
      p_room_code: code,
      p_id: String(it.id),
      p_device_id: deviceId,
    });
    if (error) {
      setToast({ type: 'err', text: translateError(error.message) });
      refresh();
      return;
    }
    if (replacing && replacing.id === it.id) {
      setReplacing(null);
      setSelected(null);
    }
    setToast({ type: 'ok', text: 'ลบเพลงออกจากคิวแล้ว' });
    refresh();
  }

  // เริ่มเปลี่ยนเพลง → เลื่อนไปที่ช่องค้นหา
  function startReplace(it) {
    setReplacing(it);
    setSelected(null);
    setQuery('');
    setResults([]);
    setTimeout(() => searchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  const ci = room ? room.current_index : 0;
  const current = room ? items[ci] || null : null;
  const nextItem = room ? items[ci + 1] || null : null;
  const waiting = useMemo(() => (room ? items.slice(ci + 1) : []), [items, room, ci]);

  // คิวของผู้ใช้คนนี้ (นับจาก device id)
  const mineIdx = useMemo(() => {
    if (!room || !deviceId) return -1;
    return items.findIndex((it, i) => i > ci && it.requester_device_id === deviceId);
  }, [items, room, ci, deviceId]);
  const myPlaying = Boolean(current && deviceId && current.requester_device_id === deviceId);
  const myActive = useMemo(
    () =>
      deviceId
        ? items.filter((it, i) => i >= ci && it.requester_device_id === deviceId).length
        : 0,
    [items, ci, deviceId]
  );

  // ถ้าเพลงที่กำลังจะเปลี่ยนเล่นไปแล้ว/ถูกลบ → ยกเลิกโหมดเปลี่ยนเพลง
  useEffect(() => {
    if (replacing && !waiting.some((w) => w.id === replacing.id)) {
      setReplacing(null);
      setSelected(null);
    }
  }, [waiting, replacing]);

  // เวลาเล่นปัจจุบัน (ประมาณจาก broadcast ของจอใหญ่)
  let curTime = 0;
  let curDur = 0;
  if (current && progress && progress.id === current.id) {
    curDur = progress.d || 0;
    curTime = progress.t + (progress.playing ? (now - progress.at) / 1000 : 0);
    if (curDur) curTime = Math.min(curTime, curDur);
  }

  if (status === 'loading') {
    return (
      <main className="flex min-h-page items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </main>
    );
  }

  if (status !== 'ok') {
    return (
      <main className="mx-auto flex min-h-page max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Logo size="md" />
        <p className="text-lg">
          {status === 'notfound' ? `ไม่พบห้อง "${code}" หรือห้องถูกปิดใช้งาน` : 'เชื่อมต่อฐานข้อมูลไม่ได้'}
        </p>
        <Link href="/list" className="btn-accent">
          เปลี่ยนรหัสห้อง
        </Link>
      </main>
    );
  }

  const closed = !room.accepting_requests;
  const limit = room.max_songs_per_user;

  return (
    <main className="mx-auto w-full max-w-lg space-y-4 px-4 pb-28 pt-4">
      {/* หัว */}
      <header className="flex items-center justify-between">
        <Logo size="sm" href="/" />
        <div className="flex items-center gap-2">
          <Link href="/list" className="rounded-full border border-line px-3 py-1 text-xs text-mute transition hover:text-accent">
            ห้อง <span className="tracking-widest text-accent">{room.code}</span> · เปลี่ยน
          </Link>
          <ThemeToggle />
        </div>
      </header>

      {/* กำลังเล่นบนจอใหญ่ */}
      <section className="card overflow-hidden">
        <div className="px-4 pt-3 text-xs tracking-wide text-accent">กำลังเล่นบนจอใหญ่</div>
        {current ? (
          <div className="flex gap-3 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.thumbnail || `https://i.ytimg.com/vi/${current.youtube_id}/mqdefault.jpg`}
              alt=""
              className="h-[60px] w-[106px] shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-semibold leading-snug text-fg">{current.title}</p>
              <p className="mt-0.5 text-xs text-mute">ขอโดย {current.requested_by}</p>
              <div className="mt-2 flex items-center gap-2">
                <ProgressBar value={curTime} max={curDur} />
                <span className="shrink-0 text-[11px] tabular-nums text-mute">
                  {curDur ? `${fmtTime(curTime)}/${fmtTime(curDur)}` : current.duration || ''}
                </span>
              </div>
              {!room.is_playing && <p className="mt-1 text-xs text-accent">หยุดชั่วคราว</p>}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 p-4 text-mute">
            <Music2 className="h-8 w-8 text-accent" />
            <p className="text-sm">ยังไม่มีเพลงเล่นอยู่ — เป็นคนแรกที่ขอเพลงเลย!</p>
          </div>
        )}
      </section>

      {/* ขอเพลง */}
      <section ref={searchRef} className="card scroll-mt-4 space-y-3 p-4">
        <h2 className="font-semibold">{replacing ? 'เปลี่ยนเพลง' : 'ขอเพลง'}</h2>

        {replacing && (
          <div className="flex items-start gap-2 rounded-xl border border-accent/60 bg-accent/10 px-3 py-2 text-sm">
            <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="text-mute">เปลี่ยนจาก: </span>
              <span className="break-words text-fg">{replacing.title}</span>
              <span className="block text-xs text-mute">ค้นหาเพลงใหม่ด้านล่าง ตำแหน่งในคิวจะคงเดิม</span>
            </span>
            <button
              onClick={() => {
                setReplacing(null);
                setSelected(null);
              }}
              className="shrink-0 rounded-lg border border-line px-2 py-1 text-xs text-mute hover:text-accent"
            >
              ยกเลิก
            </button>
          </div>
        )}

        {closed && (
          <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent">
            ห้องปิดรับเพลงชั่วคราว
          </p>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mute" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                runSearch(query);
              }
            }}
            placeholder="ค้นหาชื่อเพลง หรือวางลิงก์ YouTube"
            enterKeyHint="search"
            className="input-field pl-11 pr-10"
          />
          {query && (
            <button
              onClick={() => {
                setQuery('');
                setResults([]);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-mute hover:text-fg"
              aria-label="ล้างคำค้น"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {searching && (
          <p className="flex items-center gap-2 text-sm text-mute">
            <Loader2 className="h-4 w-4 animate-spin text-accent" /> กำลังค้นหา...
          </p>
        )}
        {searchError && <p className="text-sm text-accent">{searchError}</p>}
        {!searching && !searchError && query.trim().length >= 2 && results.length === 0 && (
          <p className="text-sm text-mute">ไม่พบผลลัพธ์</p>
        )}

        {results.length > 0 && (
          <ul className="max-h-[22rem] space-y-2 overflow-y-auto pr-1">
            {results.map((v) => {
              const active = selected?.youtube_id === v.youtube_id;
              return (
                <li key={v.youtube_id}>
                  <button
                    onClick={() => setSelected(active ? null : v)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border p-2 text-left transition',
                      active ? 'border-accent bg-accent/10' : 'border-line bg-ink/60 hover:border-accent/50'
                    )}
                  >
                    <div className="relative shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={v.thumbnail} alt="" className="h-[54px] w-[96px] rounded-md object-cover" />
                      {v.duration && (
                        <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 text-[10px] tabular-nums text-white">
                          {v.duration}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium leading-snug text-fg">{v.title}</p>
                      {v.channel && <p className="mt-0.5 truncate text-xs text-mute">{v.channel}</p>}
                    </div>
                    {active && <Check className="h-5 w-5 shrink-0 text-accent" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {selected && (
          <div className="flex items-center gap-2 rounded-xl border border-accent/60 bg-accent/10 px-3 py-2 text-sm">
            <Check className="h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate">เลือกแล้ว: {selected.title}</span>
          </div>
        )}

        {!replacing && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ชื่อผู้ขอเพลง"
            maxLength={40}
            className="input-field"
          />
        )}

        <button
          onClick={submit}
          disabled={!selected || submitting || closed || (!replacing && !name.trim())}
          className="btn-accent w-full py-4 text-lg"
        >
          {submitting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : replacing ? (
            <RefreshCw className="h-5 w-5" />
          ) : (
            <Send className="h-5 w-5" />
          )}
          {replacing ? 'เปลี่ยนเป็นเพลงนี้' : 'ตกลง'}
        </button>
        {limit > 0 && (
          <p className="text-center text-xs text-mute">
            คุณขอเพลงที่ยังไม่เล่นจบได้สูงสุด {limit} เพลง (ตอนนี้ {myActive}/{limit})
          </p>
        )}
      </section>

      {/* เพลงต่อไป + ลำดับของคุณ */}
      <section className="rounded-2xl border border-accent/60 bg-card p-4">
        <div className="flex items-start gap-3">
          <Star className="mt-0.5 h-5 w-5 shrink-0 fill-accent text-accent" />
          <div className="min-w-0 space-y-2">
            <p className="text-sm">
              <span className="text-mute">เพลงต่อไปคือ: </span>
              <b className="text-fg">{nextItem ? nextItem.title : 'ยังไม่มีเพลงถัดไป'}</b>
            </p>
            <p className="text-sm">
              <span className="text-mute">เพลงของคุณอยู่ลำดับที่: </span>
              {myPlaying ? (
                <b className="text-accent">กำลังเล่นอยู่ตอนนี้ 🎉</b>
              ) : mineIdx >= 0 ? (
                <b className="text-lg text-accent">{mineIdx - ci}</b>
              ) : (
                <b className="text-fg">—</b>
              )}
              {mineIdx >= 0 && !myPlaying && <span className="text-mute"> (ถัดจากเพลงที่เล่นอยู่)</span>}
            </p>
          </div>
        </div>
      </section>

      {/* คิวทั้งหมด */}
      <section className="card p-4">
        <h2 className="mb-3 font-semibold">
          คิวเพลงที่รอเล่น <span className="text-sm font-normal text-mute">({waiting.length})</span>
        </h2>
        {waiting.length === 0 ? (
          <p className="py-4 text-center text-sm text-mute">คิวว่าง</p>
        ) : (
          <ol className="space-y-2">
            {waiting.map((it, i) => {
              const mine = it.requester_device_id === deviceId;
              return (
                <li
                  key={it.id}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border p-2 sm:gap-3',
                    mine ? 'border-accent/60 bg-accent/5' : 'border-line bg-ink/60'
                  )}
                >
                  <span className="w-7 shrink-0 text-center text-lg font-semibold text-accent">{i + 1}</span>
                  {it.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={it.thumbnail} alt="" className="h-10 w-[72px] shrink-0 rounded-md object-cover" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-sm font-medium text-fg', mine ? 'line-clamp-2 break-words leading-snug' : 'truncate')}>
                      {it.title}
                    </p>
                    <p className="truncate text-xs text-mute">ขอโดย {it.requested_by}</p>
                  </div>
                  {mine && (
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="mr-1 hidden rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-on-accent min-[420px]:inline">
                        ของคุณ
                      </span>
                      <button
                        onClick={() => startReplace(it)}
                        className={cn(
                          'btn-ghost !p-2',
                          replacing?.id === it.id && '!border-accent !text-accent'
                        )}
                        aria-label="เปลี่ยนเพลง"
                        title="เปลี่ยนเพลง"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => removeMine(it)}
                        className="btn-ghost !p-2 hover:!border-red-400 hover:!text-red-300"
                        aria-label="ลบเพลง"
                        title="ลบเพลง"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {toast && (
        <div
          role="status"
          className={cn(
            'fixed inset-x-4 bottom-5 z-50 mx-auto max-w-md rounded-xl border px-4 py-3 text-center text-sm font-medium shadow-lg',
            toast.type === 'ok' ? 'border-accent bg-accent text-on-accent' : 'border-accent/60 bg-card text-accent'
          )}
        >
          {toast.text}
        </div>
      )}
    </main>
  );
}
