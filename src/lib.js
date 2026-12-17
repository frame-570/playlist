'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

// ค่าเชื่อมต่อ Supabase — publishable key เปิดเผยในโค้ดได้ (ความปลอดภัยคุมด้วย RLS)
// ถ้าตั้ง env NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY จะใช้ค่าจาก env แทน
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ulzvgxxxntcwwsmmjqxp.supabase.co';
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Zi7DC56QLovfd5Z6OA7vXA_LevTDW-y';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { params: { eventsPerSecond: 10 } },
});

// ===================== utils =====================
export function cn(...args) {
  return args.filter(Boolean).join(' ');
}

// รหัสห้อง: ตัดช่องว่าง + ตัวพิมพ์ใหญ่
export function normalizeCode(s) {
  return String(s || '').replace(/\s+/g, '').toUpperCase();
}

export const ROOM_CODE_REGEX = /^[A-Z0-9ก-๙_-]{2,20}$/;

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

function uuid() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  return 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function randomKey() {
  return uuid();
}

// รหัสอุปกรณ์ของผู้ขอเพลง (เก็บใน localStorage) ใช้นับโควตาและหาคิวของตัวเอง
export function getDeviceId() {
  try {
    let id = localStorage.getItem('playlist_device_id');
    if (!id) {
      id = uuid();
      localStorage.setItem('playlist_device_id', id);
    }
    return id;
  } catch {
    return 'anon-device';
  }
}

export function getSavedName() {
  try {
    return localStorage.getItem('playlist_name') || '';
  } catch {
    return '';
  }
}

export function saveName(name) {
  try {
    localStorage.setItem('playlist_name', name);
  } catch {}
}

export function getLastRoom() {
  try {
    return localStorage.getItem('playlist_last_room') || '';
  } catch {
    return '';
  }
}

export function saveLastRoom(code) {
  try {
    localStorage.setItem('playlist_last_room', code);
  } catch {}
}

// ===================== useRoom (ห้อง + คิว + Realtime + Presence) =====================


/**
 * ดึงข้อมูลห้อง + คิว, subscribe Realtime, Presence (นับคนออนไลน์) และ Broadcast (ส่งเวลาเล่นจากจอใหญ่ไปมือถือ)
 * role: 'screen' (จอใหญ่) | 'phone' (มือถือ)
 */
export function useRoom(code, role) {
  const [room, setRoom] = useState(null);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ok | notfound | error
  const [online, setOnline] = useState(0);
  const [progress, setProgress] = useState(null); // { id, t, d, playing, at }
  const channelRef = useRef(null);
  const readyRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!supabase || !code) return;
    const [r, q] = await Promise.all([
      supabase.from('rooms').select('*').eq('code', code).maybeSingle(),
      supabase
        .from('queue_items')
        .select('*')
        .eq('room_code', code)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);
    if (r.error || q.error) {
      setStatus((s) => (s === 'ok' ? s : 'error'));
      return;
    }
    if (!r.data || !r.data.is_active) {
      setRoom(null);
      setItems([]);
      setStatus('notfound');
      return;
    }
    setRoom(r.data);
    setItems(q.data || []);
    setStatus('ok');
  }, [code]);

  useEffect(() => {
    if (!supabase || !code) return undefined;
    refresh();

    const ch = supabase.channel(`room:${code}`, {
      config: { presence: { key: randomKey() }, broadcast: { self: false } },
    });
    channelRef.current = ch;

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'queue_items', filter: `room_code=eq.${code}` },
      () => refresh()
    )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${code}` },
        () => refresh()
      )
      .on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState();
        let n = 0;
        for (const k of Object.keys(st)) {
          if (st[k].some((m) => m.role === 'phone')) n += 1;
        }
        setOnline(n);
      })
      .on('broadcast', { event: 'progress' }, ({ payload }) => {
        setProgress({ ...payload, at: Date.now() });
      })
      .subscribe(async (s) => {
        if (s === 'SUBSCRIBED') {
          readyRef.current = true;
          await ch.track({ role });
        }
      });

    // กันพลาด: โพลทุก 10 วินาที และรีเฟรชเมื่อกลับมาเปิดแท็บ
    const timer = setInterval(refresh, 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      readyRef.current = false;
      channelRef.current = null;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(ch);
    };
  }, [code, role, refresh]);

  const sendProgress = useCallback((payload) => {
    if (readyRef.current && channelRef.current) {
      channelRef.current.send({ type: 'broadcast', event: 'progress', payload });
    }
  }, []);

  return { room, items, status, online, progress, refresh, sendProgress };
}
