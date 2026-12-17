# playlist ✦ Real-time Jukebox

ระบบขอเพลงขึ้นจอใหญ่ + เล่นวิดีโอ YouTube แบบเรียลไทม์ (Next.js App Router · Tailwind · Lucide · Supabase)

## โครงสร้างโปรเจกต์

```
playlist/
├─ supabase/schema.sql          ← รันครั้งเดียวใน Supabase SQL Editor (ตาราง + RLS + Realtime + ฟังก์ชัน)
├─ src/
│  ├─ app/
│  │  ├─ layout.js, globals.css, icon.svg
│  │  ├─ page.js                ← / กรอกรหัสห้อง
│  │  ├─ room/[code]/page.js    ← จอใหญ่ (YouTube + QR + คิว)
│  │  ├─ list/page.js           ← มือถือ: ค้นหา/ขอเพลง
│  │  ├─ admin/page.js          ← แอดมิน
│  │  └─ api/
│  │     ├─ search/route.js     ← ค้นหา YouTube / อ่านลิงก์ที่วาง
│  │     └─ admin/{login,logout,data,action}/route.js
│  ├─ components/               ← StarBackground, Logo, YouTubePlayer, ProgressBar, NotConfigured
│  └─ lib/                      ← supabase, supabaseAdmin, adminAuth, useRoom, youtube, utils
├─ .env.example
└─ package.json, tailwind.config.js, ...
```

## วิธีติดตั้ง

1. **Supabase**: สร้างโปรเจกต์ → SQL Editor → วางไฟล์ `supabase/schema.sql` → Run  
   (จะสร้างห้องตัวอย่างรหัส `DEMO` ให้ด้วย)
2. คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ค่า (URL, anon key, service_role key, ADMIN_PASSWORD)
3. ```bash
   npm install
   npm run dev
   ```
4. เปิด `http://localhost:3000/admin` → เข้าด้วย ADMIN_PASSWORD → สร้างห้อง → กด "เปิดจอใหญ่"

## Deploy บน Vercel

1. Push ขึ้น GitHub → Import project บน Vercel
2. ใส่ Environment Variables ตาม `.env.example` → Deploy
3. (ถ้าอยากให้ QR ชี้โดเมนที่กำหนด) ตั้ง `NEXT_PUBLIC_SITE_URL=https://ชื่อโดเมนของคุณ`

## หลักการทำงาน

- `rooms.current_index` = ตำแหน่งเพลงที่กำลังเล่นในคิว (เรียงตาม `position`) — เปิดห้องใหม่จะเล่นต่อจากตำแหน่งนี้ทันที
- เพลงจบ → จอใหญ่เรียก `advance_room` → ทุกหน้าอัปเดตผ่าน Realtime
- ขอเพลง = `add_song` (ตรวจห้อง/โควตาต่อคน/เพลงซ้ำในฐานข้อมูล) ; ผู้ใช้เขียนตารางตรงๆ ไม่ได้ (RLS)
- หน้า `/admin` ใช้ `SUPABASE_SERVICE_ROLE_KEY` ฝั่งเซิร์ฟเวอร์เท่านั้น
- ออนไลน์ = Supabase Presence ; แถบเวลาบนมือถือ = Broadcast จากจอใหญ่

## หมายเหตุ

- เบราว์เซอร์อาจบล็อกการเล่นอัตโนมัติครั้งแรก → จอใหญ่จะมีปุ่ม "แตะเพื่อเริ่มเล่น" ให้กด 1 ครั้ง
- การค้นหา: ถ้าตั้ง `YOUTUBE_API_KEY` จะใช้ YouTube Data API (เสถียรกว่า และกรองวิดีโอที่ห้ามฝังออก) ถ้าไม่ตั้งจะใช้โหมดสำรอง (อาจถูก YouTube บล็อกบางครั้งบน Vercel) ส่วนการวางลิงก์ใช้ oEmbed
- วิดีโอที่เจ้าของห้ามฝัง จะถูกข้ามไปเพลงถัดไปอัตโนมัติ
