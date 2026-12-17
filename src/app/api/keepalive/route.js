import { NextResponse } from 'next/server';

// เรียกวันละครั้งโดย Vercel Cron (ดู vercel.json) เพื่อไม่ให้โปรเจกต์ Supabase ฟรีถูก pause เพราะไม่มีการใช้งาน
// ค่าเชื่อมต่อต้องตรงกับใน src/lib.js
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ulzvgxxxntcwwsmmjqxp.supabase.co';
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Zi7DC56QLovfd5Z6OA7vXA_LevTDW-y';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rooms?select=id&limit=1`, {
      headers: { apikey: SUPABASE_KEY },
      cache: 'no-store',
    });
    return NextResponse.json({ ok: res.ok, status: res.status });
  } catch {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
