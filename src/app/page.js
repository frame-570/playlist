'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, LogIn, Smartphone } from 'lucide-react';
import { Logo, ThemeToggle } from '@/components';
import { getLastRoom, normalizeCode, saveLastRoom, supabase } from '@/lib';

export default function HomePage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCode(getLastRoom());
  }, []);


  async function onSubmit(e) {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!c) {
      setError('กรุณากรอกรหัสห้อง');
      return;
    }
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase
      .from('rooms')
      .select('code,is_active')
      .eq('code', c)
      .maybeSingle();
    if (err) {
      setError('เชื่อมต่อฐานข้อมูลไม่ได้ ลองใหม่อีกครั้ง');
      setBusy(false);
      return;
    }
    if (!data) {
      setError(`ไม่พบห้อง "${c}" ตรวจสอบรหัสห้องอีกครั้ง`);
      setBusy(false);
      return;
    }
    if (!data.is_active) {
      setError(`ห้อง "${c}" ปิดใช้งานอยู่`);
      setBusy(false);
      return;
    }
    saveLastRoom(c);
    router.push(`/room/${encodeURIComponent(c)}`);
  }

  return (
    <main className="mx-auto flex min-h-page w-full max-w-md flex-col items-center justify-center px-5 py-10">
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      <Logo size="lg" />
      <p className="mt-3 text-center text-sm text-mute">ขอเพลงขึ้นจอใหญ่ เล่นพร้อมกันแบบเรียลไทม์</p>

      <form onSubmit={onSubmit} className="card mt-10 w-full space-y-4 p-5">
        <label htmlFor="code" className="block text-sm text-mute">
          รหัสห้อง
        </label>
        <input
          id="code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError('');
          }}
          placeholder="เช่น PARTY"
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

      <Link href="/list" className="mt-6 inline-flex items-center gap-2 text-sm text-mute transition hover:text-accent">
        <Smartphone className="h-4 w-4" />
        มาขอเพลงจากมือถือ?
      </Link>
    </main>
  );
}
