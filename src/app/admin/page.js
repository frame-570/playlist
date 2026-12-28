'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { Logo, ThemeToggle } from '@/components';
import { cn, normalizeCode, supabase } from '@/lib';

const PW_KEY = 'playlist_admin_pw';

const ERRORS = {
  UNAUTHORIZED: 'รหัสผ่านไม่ถูกต้อง',
  CODE_EXISTS: 'รหัสห้องนี้ถูกใช้แล้ว',
  INVALID_CODE: 'รหัสห้องต้องยาว 2-20 ตัว ใช้ A-Z, 0-9, ภาษาไทย, - หรือ _',
  PASSWORD_TOO_SHORT: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร',
};

function errText(message = '') {
  for (const k of Object.keys(ERRORS)) if (message.includes(k)) return ERRORS[k];
  return message || 'ทำรายการไม่สำเร็จ';
}

export default function AdminPage() {
  const [pw, setPw] = useState(null); // null = กำลังเช็ก, '' = ยังไม่ล็อกอิน, อื่นๆ = ล็อกอินแล้ว
  const [rooms, setRooms] = useState([]);
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState('');
  const [msg, setMsg] = useState('');
  const [history, setHistory] = useState(null); // null = กำลังโหลด, [] = ว่าง
  const [historyError, setHistoryError] = useState('');
  const selectedRef = useRef('');
  selectedRef.current = selected;
  const pwRef = useRef('');
  pwRef.current = pw;

  // ล็อกอินค้างไว้ในแท็บนี้ (sessionStorage)
  useEffect(() => {
    (async () => {
      let saved = '';
      try {
        saved = sessionStorage.getItem(PW_KEY) || '';
      } catch {}
      if (saved) {
        const { data } = await supabase.rpc('admin_login', { p_password: saved });
        if (data === true) return setPw(saved);
      }
      setPw('');
    })();
  }, []);

  const load = useCallback(async () => {
    const [r, q] = await Promise.all([
      supabase.from('rooms').select('*').order('created_at', { ascending: false }),
      selectedRef.current
        ? supabase
            .from('queue_items')
            .select('*')
            .eq('room_code', selectedRef.current)
            .order('position', { ascending: true })
            .order('created_at', { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);
    if (r.error) return setMsg('โหลดข้อมูลไม่สำเร็จ');
    setRooms(r.data || []);
    setItems(q.data || []);
  }, []);

  useEffect(() => {
    if (!pw) return undefined;
    load();
    const t = setInterval(() => {
      if (!document.hidden) load();
    }, 5000);
    return () => clearInterval(t);
  }, [pw, load, selected]);

  // ประวัติเพลงของห้องที่เลือก (อ่านผ่านฟังก์ชันแอดมินเท่านั้น คนทั่วไปอ่านไม่ได้)
  const loadHistory = useCallback(async () => {
    const code = selectedRef.current;
    if (!code || !pwRef.current) return;
    const { data, error } = await supabase.rpc('admin_get_history', {
      p_password: pwRef.current,
      p_code: code,
      p_limit: 300,
    });
    if (selectedRef.current !== code) return;
    if (error) {
      setHistory([]);
      setHistoryError(
        error.message.includes('UNAUTHORIZED')
          ? 'รหัสผ่านไม่ถูกต้อง'
          : 'ยังโหลดประวัติไม่ได้ — ตรวจว่ารันไฟล์ history.sql ใน Supabase แล้ว'
      );
      return;
    }
    setHistoryError('');
    setHistory(data || []);
  }, []);

  useEffect(() => {
    setHistory(null);
    setHistoryError('');
    if (!pw || !selected) return undefined;
    loadHistory();
    const t = setInterval(loadHistory, 8000);
    return () => clearInterval(t);
  }, [pw, selected, loadHistory]);

  function logout() {
    try {
      sessionStorage.removeItem(PW_KEY);
    } catch {}
    setPw('');
    setSelected('');
  }

  // เรียกฟังก์ชันแอดมินในฐานข้อมูล (แนบรหัสผ่านทุกครั้ง)
  async function act(fn, args = {}) {
    setMsg('');
    const { error } = await supabase.rpc(fn, { p_password: pw, ...args });
    if (error) {
      if (error.message.includes('UNAUTHORIZED') && fn !== 'admin_change_password') logout();
      setMsg(errText(error.message));
      return false;
    }
    await load();
    return true;
  }

  if (pw === null) {
    return (
      <main className="flex min-h-page items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </main>
    );
  }

  if (!pw) {
    return (
      <LoginView
        onDone={(p) => {
          try {
            sessionStorage.setItem(PW_KEY, p);
          } catch {}
          setPw(p);
        }}
      />
    );
  }

  const room = rooms.find((r) => r.code === selected) || null;

  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <header className="flex w-full items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size="sm" href="/" />
          <span className="rounded-full border border-accent/50 px-2.5 py-0.5 text-xs text-accent">แอดมิน</span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <button onClick={logout} className="btn-ghost shrink-0">
            <LogOut className="h-4 w-4" /> ออกจากระบบ
          </button>
        </div>
      </header>

      {msg && (
        <p role="alert" className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent">
          {msg}
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        {/* รายการห้อง (มือถือ: อยู่บนสุด เลือกห้องแล้วเลื่อนลงไปควบคุมได้เลย) */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <section className="card p-4">
            <h2 className="mb-3 font-semibold">ห้องทั้งหมด ({rooms.length})</h2>
            {rooms.length === 0 ? (
              <p className="py-3 text-center text-sm text-mute">ยังไม่มีห้อง</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {rooms.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => setSelected(r.code)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition',
                        selected === r.code ? 'border-accent bg-accent/10' : 'border-line bg-ink/60 hover:border-accent/50'
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{r.name || r.code}</span>
                        <span className="block text-xs tracking-widest text-accent">{r.code}</span>
                      </span>
                      <span className="flex shrink-0 gap-1 text-[10px]">
                        {!r.is_active && <span className="rounded-full border border-line px-2 py-0.5 text-mute">ปิดห้อง</span>}
                        {r.is_active && !r.accepting_requests && (
                          <span className="rounded-full border border-accent/50 px-2 py-0.5 text-accent">ปิดรับเพลง</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* ขวา: ควบคุมห้อง */}
        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {!room ? (
            <section className="card flex h-full min-h-[160px] items-center justify-center p-8 text-center text-mute">
              เลือกห้องจากรายการเพื่อควบคุม
            </section>
          ) : (
            <RoomControl
              key={room.code}
              room={room}
              items={items}
              act={act}
              history={history}
              historyError={historyError}
              reloadHistory={loadHistory}
              onDeleted={() => setSelected('')}
            />
          )}
        </div>

        {/* สร้างห้อง + เปลี่ยนรหัสผ่าน (มือถือ: อยู่ล่างสุด) */}
        <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-start-1 lg:row-start-2">
          <CreateRoom act={act} onCreated={(c) => setSelected(c)} />

          <ChangePassword
            onChange={async (newPw) => {
              const ok = await act('admin_change_password', { p_new: newPw });
              if (ok) {
                try {
                  sessionStorage.setItem(PW_KEY, newPw);
                } catch {}
                setPw(newPw);
              }
              return ok;
            }}
          />
        </div>
      </div>
    </main>
  );
}

/* ------------------------- ล็อกอิน ------------------------- */
function LoginView({ onDone }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.rpc('admin_login', { p_password: value });
    setBusy(false);
    if (err) return setError('เชื่อมต่อฐานข้อมูลไม่ได้ (ลองรัน schema.sql แล้วหรือยัง?)');
    if (data !== true) return setError('รหัสผ่านไม่ถูกต้อง');
    onDone(value);
  }

  return (
    <main className="mx-auto flex min-h-page w-full max-w-sm flex-col items-center justify-center px-5">
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      <Logo size="lg" />
      <p className="mt-3 text-sm text-mute">ผู้ดูแลระบบ</p>
      <form onSubmit={submit} className="card mt-8 w-full space-y-4 p-5">
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mute" />
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="รหัสผ่านแอดมิน"
            autoFocus
            className="input-field pl-11"
          />
        </div>
        {error && (
          <p role="alert" className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !value} className="btn-accent w-full">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          เข้าสู่ระบบ
        </button>
      </form>
    </main>
  );
}

/* ------------------------- สร้างห้อง ------------------------- */
function CreateRoom({ act, onCreated }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [max, setMax] = useState(3);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const c = normalizeCode(code);
    const ok = await act('admin_create_room', {
      p_code: c,
      p_name: name,
      p_max: parseInt(max, 10) || 0,
    });
    setBusy(false);
    if (ok) {
      setCode('');
      setName('');
      onCreated(c);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className="font-semibold">สร้างห้องใหม่</h2>
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="รหัสห้อง (เช่น PARTY)"
        maxLength={20}
        className="input-field tracking-widest"
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="ชื่อห้อง"
        maxLength={80}
        className="input-field"
      />
      <label className="block text-sm text-mute">
        จำกัดเพลงต่อคน (0 = ไม่จำกัด)
        <input
          type="number"
          min={0}
          max={50}
          value={max}
          onChange={(e) => setMax(e.target.value)}
          className="input-field mt-1"
        />
      </label>
      <button type="submit" disabled={busy || !code.trim()} className="btn-accent w-full">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        สร้างห้อง
      </button>
    </form>
  );
}

/* ------------------------- เปลี่ยนรหัสผ่านแอดมิน ------------------------- */
function ChangePassword({ onChange }) {
  const [value, setValue] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const ok = await onChange(value);
    if (ok) {
      setValue('');
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <KeyRound className="h-4 w-4 text-accent" /> เปลี่ยนรหัสผ่านแอดมิน
      </h2>
      <input
        type="password"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="รหัสผ่านใหม่ (อย่างน้อย 4 ตัว)"
        className="input-field"
      />
      <button type="submit" disabled={value.length < 4} className="btn-ghost w-full">
        {done ? 'เปลี่ยนรหัสผ่านแล้ว ✓' : 'บันทึกรหัสผ่านใหม่'}
      </button>
    </form>
  );
}

/* ------------------------- ควบคุมห้อง ------------------------- */
function RoomControl({ room, items, act, onDeleted, history, historyError, reloadHistory }) {
  const [max, setMax] = useState(String(room.max_songs_per_user));
  const [name, setName] = useState(room.name || '');
  const ci = room.current_index;
  const current = items[ci] || null;
  const queue = items.slice(ci + 1);
  const played = items.slice(0, ci);
  const code = { p_code: room.code };
  const patch = (obj) => act('admin_update_room', { ...code, p_patch: obj });
  const remove = (id) => act('admin_remove_song', { p_id: id });

  async function confirmAct(text, fn, args, after) {
    if (!window.confirm(text)) return;
    const ok = await act(fn, args);
    if (ok && after) after();
  }

  return (
    <div className="space-y-5">
      <section className="card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{room.name || room.code}</h2>
            <p className="text-sm tracking-widest text-accent">{room.code}</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Link href={`/room/${encodeURIComponent(room.code)}`} target="_blank" className="btn-ghost">
              <ExternalLink className="h-4 w-4" /> เปิดจอใหญ่
            </Link>
            <button
              className="btn-ghost !text-fg hover:!border-red-400 hover:!text-red-300"
              onClick={() => confirmAct(`ลบห้อง ${room.code} และเพลงทั้งหมดในห้อง?`, 'admin_delete_room', code, onDeleted)}
            >
              <Trash2 className="h-4 w-4" /> ลบห้อง
            </button>
          </div>
        </div>

        {/* เพลงที่กำลังเล่น + ปุ่มควบคุม */}
        <div className="rounded-xl border border-line bg-ink/60 p-3">
          <p className="text-xs tracking-wide text-accent">
            กำลังเล่น ({Math.min(ci + 1, items.length)}/{items.length})
          </p>
          <p className="mt-1 line-clamp-2 break-words font-medium">{current ? current.title : 'ไม่มีเพลงที่กำลังเล่น'}</p>
          {current && <p className="text-xs text-mute">ขอโดย {current.requested_by}</p>}
          <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button className="btn-ghost !px-2 sm:!px-4" disabled={ci <= 0} onClick={() => act('admin_step', { ...code, p_delta: -1 })}>
              <SkipBack className="h-4 w-4" /> ก่อนหน้า
            </button>
            <button className="btn-accent !px-3 !py-2.5 sm:!px-5" onClick={() => patch({ is_playing: !room.is_playing })}>
              {room.is_playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {room.is_playing ? 'หยุดชั่วคราว' : 'เล่นต่อ'}
            </button>
            <button className="btn-ghost !px-2 sm:!px-4" disabled={!current} onClick={() => act('admin_step', { ...code, p_delta: 1 })}>
              ข้าม <SkipForward className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ตั้งค่าห้อง */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle
            label="เปิดรับเพลง"
            desc="ปิดชั่วคราวเพื่อไม่ให้ใครขอเพลงเพิ่ม"
            checked={room.accepting_requests}
            onChange={(v) => patch({ accepting_requests: v })}
          />
          <Toggle
            label="เปิดใช้งานห้อง"
            desc="ปิดแล้วจะเข้าห้องนี้ไม่ได้"
            checked={room.is_active}
            onChange={(v) => patch({ is_active: v })}
          />
          <div className="flex min-w-0 items-end gap-2">
            <label className="min-w-0 flex-1 text-sm text-mute">
              ชื่อห้อง
              <input value={name} onChange={(e) => setName(e.target.value)} className="input-field mt-1 !py-2" />
            </label>
            <button className="btn-ghost" onClick={() => patch({ name })}>
              บันทึก
            </button>
          </div>
          <div className="flex min-w-0 items-end gap-2">
            <label className="min-w-0 flex-1 text-sm text-mute">
              เพลงต่อคน (0 = ไม่จำกัด)
              <input
                type="number"
                min={0}
                max={50}
                value={max}
                onChange={(e) => setMax(e.target.value)}
                className="input-field mt-1 !py-2"
              />
            </label>
            <button className="btn-ghost" onClick={() => patch({ max_songs_per_user: parseInt(max, 10) || 0 })}>
              บันทึก
            </button>
          </div>
        </div>
      </section>

      {/* คิว */}
      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">
            คิวที่รอเล่น <span className="text-sm font-normal text-mute">({queue.length})</span>
          </h3>
          <button
            className="btn-ghost !py-1.5 hover:!border-red-400 hover:!text-red-300"
            disabled={items.length === 0}
            onClick={() => confirmAct('ล้างคิวทั้งหมดในห้องนี้?', 'admin_clear_queue', code)}
          >
            <Trash2 className="h-4 w-4" /> ล้างคิวทั้งหมด
          </button>
        </div>

        {queue.length === 0 ? (
          <p className="py-4 text-center text-sm text-mute">คิวว่าง</p>
        ) : (
          <ol className="space-y-2">
            {queue.map((it, i) => (
              <QueueRow
                key={it.id}
                n={i + 1}
                item={it}
                canUp={i > 0}
                canDown={i < queue.length - 1}
                onUp={() => act('admin_move_song', { p_id: it.id, p_dir: -1 })}
                onDown={() => act('admin_move_song', { p_id: it.id, p_dir: 1 })}
                onRemove={() => remove(it.id)}
              />
            ))}
          </ol>
        )}

        {(current || played.length > 0) && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-mute hover:text-accent">
              เล่นไปแล้ว / กำลังเล่น ({played.length + (current ? 1 : 0)})
            </summary>
            <ol className="mt-2 space-y-2">
              {current && <QueueRow n="▶" item={current} onRemove={() => remove(current.id)} playing />}
              {[...played].reverse().map((it) => (
                <QueueRow key={it.id} n="✓" item={it} onRemove={() => remove(it.id)} dim />
              ))}
            </ol>
          </details>
        )}
      </section>

      <HistoryPanel
        history={history}
        error={historyError}
        onClear={async () => {
          if (!window.confirm('ล้างประวัติเพลงของห้องนี้ทั้งหมด?')) return;
          const ok = await act('admin_clear_history', code);
          if (ok) reloadHistory();
        }}
      />
    </div>
  );
}

/* ------------------------- ประวัติเพลง (เห็นเฉพาะแอดมิน) ------------------------- */
function fmtPlayed(iso) {
  try {
    return new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function HistoryPanel({ history, error, onClear }) {
  const count = history ? history.length : 0;
  return (
    <section className="card p-4">
      <details>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold">
            <History className="h-4 w-4 text-accent" /> ประวัติเพลงที่เปิดแล้ว
            <span className="text-sm font-normal text-mute">({count})</span>
          </h3>
          <span className="text-xs text-mute">แตะเพื่อดู</span>
        </summary>

        <div className="mt-3 space-y-2">
          {error && <p className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent">{error}</p>}
          {history === null && !error && (
            <p className="flex items-center justify-center gap-2 py-4 text-sm text-mute">
              <Loader2 className="h-4 w-4 animate-spin text-accent" /> กำลังโหลด...
            </p>
          )}
          {history && history.length === 0 && !error && (
            <p className="py-4 text-center text-sm text-mute">
              ยังไม่มีประวัติ — จะบันทึกเมื่อเพลงเริ่มเล่นบนจอใหญ่
            </p>
          )}

          {history && history.length > 0 && (
            <>
              <ol className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-2 rounded-xl border border-line bg-ink/60 p-2 sm:gap-3">
                    {h.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={h.thumbnail}
                        alt=""
                        className="hidden h-10 w-[72px] shrink-0 rounded-md object-cover min-[430px]:block"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 break-words text-sm font-medium leading-snug">{h.title}</p>
                      <p className="truncate text-xs text-mute">
                        ขอโดย {h.requested_by || '-'} · {fmtPlayed(h.played_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <button
                className="btn-ghost w-full !py-2 hover:!border-red-400 hover:!text-red-300 sm:w-auto"
                onClick={onClear}
              >
                <Trash2 className="h-4 w-4" /> ล้างประวัติห้องนี้
              </button>
            </>
          )}
        </div>
      </details>
    </section>
  );
}

function QueueRow({ n, item, onUp, onDown, onRemove, canUp, canDown, dim, playing }) {
  return (
    <li
      className={cn(
        'flex items-center gap-2 rounded-xl border p-2 sm:gap-3',
        playing ? 'border-accent/60 bg-accent/5' : 'border-line bg-ink/60',
        dim && 'opacity-60'
      )}
    >
      <span className="w-6 shrink-0 text-center font-semibold text-accent sm:w-7">{n}</span>
      {item.thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumbnail} alt="" className="hidden h-10 w-[72px] shrink-0 rounded-md object-cover min-[430px]:block" />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-sm font-medium leading-snug">{item.title}</p>
        <p className="truncate text-xs text-mute">ขอโดย {item.requested_by}</p>
      </div>
      <div className="flex shrink-0 gap-1">
        {onUp && (
          <button className="btn-ghost !p-2" disabled={!canUp} onClick={onUp} aria-label="เลื่อนขึ้น">
            <ArrowUp className="h-4 w-4" />
          </button>
        )}
        {onDown && (
          <button className="btn-ghost !p-2" disabled={!canDown} onClick={onDown} aria-label="เลื่อนลง">
            <ArrowDown className="h-4 w-4" />
          </button>
        )}
        <button
          className="btn-ghost !p-2 hover:!border-red-400 hover:!text-red-300"
          onClick={onRemove}
          aria-label="ลบเพลง"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

function Toggle({ label, desc, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink/60 px-3 py-2.5 text-left transition hover:border-accent/50"
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-mute">{desc}</span>
      </span>
      <span className={cn('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-line')}>
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full transition-all',
            checked ? 'left-[22px] bg-ink' : 'left-0.5 bg-mute'
          )}
        />
      </span>
    </button>
  );
}
