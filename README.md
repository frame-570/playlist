# playlist ✦ Real-time Jukebox

ระบบขอเพลงขึ้นจอใหญ่ + เล่นวิดีโอ YouTube แบบเรียลไทม์ (Next.js App Router · Tailwind · Lucide · Supabase)

## โครงสร้างโปรเจกต์

```
playlist/
├─ supabase/schema.sql        ← รันครั้งเดียวใน Supabase SQL Editor (ตาราง + RLS + Realtime + ฟังก์ชัน + รหัสแอดมิน)
├─ src/
│  ├─ lib.js                  ← เชื่อม Supabase + ฟังก์ชันช่วย + useRoom (ใส่ URL/Key ที่ไฟล์นี้)
│  ├─ components.js           ← StarBackground, Logo, ProgressBar, YouTubePlayer
│  └─ app/
│     ├─ layout.js            ← โครงหน้า + footer
│     ├─ globals.css, icon.svg (favicon แผ่นเสียง)
│     ├─ page.js              ← /          กรอกรหัสห้อง
│     ├─ room/[code]/page.js  ← /room/xx   จอใหญ่ (YouTube + QR + คิว)
│     ├─ list/page.js         ← /list      มือถือขอเพลง
│     ├─ admin/page.js        ← /admin     แอดมิน
│     └─ api/search/route.js  ← ค้นหา YouTube
└─ package.json, tailwind.config.js, postcss.config.js, jsconfig.json, .gitignore
```

## วิธีติดตั้ง

1. **Supabase** → SQL Editor → วางไฟล์ `supabase/schema.sql` → Run  
   (สร้างห้องตัวอย่าง `DEMO` และตั้งรหัสแอดมินเริ่มต้นเป็น `admin1234`)
2. `npm install` แล้ว `npm run dev` → เปิด `http://localhost:3000/admin`
3. เข้าด้วย `admin1234` → **เปลี่ยนรหัสผ่านทันที** ที่กล่อง "เปลี่ยนรหัสผ่านแอดมิน" → สร้างห้อง → กด "เปิดจอใหญ่"

ไม่ต้องตั้งไฟล์ `.env` — URL และ publishable key ของ Supabase ใส่ไว้ใน `src/lib.js` แล้ว

## Deploy บน Vercel

Push ขึ้น GitHub → Import project บน Vercel → Deploy (ไม่ต้องใส่ Environment Variables)

ตัวเลือก (ใส่ใน Vercel > Settings > Environment Variables):
- `YOUTUBE_API_KEY` — ค้นหาเพลงเสถียรกว่า และกรองวิดีโอที่ห้ามฝังออก (ถ้าไม่ใส่จะใช้โหมดสำรอง)
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — ใช้แทนค่าใน `src/lib.js`

## หลักการทำงาน

- `rooms.current_index` = ตำแหน่งเพลงที่กำลังเล่นในคิว — เปิดห้องใหม่จะเล่นต่อจากตำแหน่งนี้ทันที
- เพลงจบ → จอใหญ่เรียก `advance_room` → ทุกหน้าอัปเดตผ่าน Realtime
- ขอเพลง = `add_song` (ตรวจห้อง/โควตาต่อคน/เพลงซ้ำในฐานข้อมูล) ; ผู้ใช้เขียนตารางตรงๆ ไม่ได้ (RLS)
- แอดมิน: รหัสผ่านเก็บเป็น bcrypt hash ในตาราง `admin_settings` (anon อ่านไม่ได้) ; ทุกคำสั่งแอดมินเป็นฟังก์ชัน `admin_*` ที่ตรวจรหัสในฐานข้อมูลก่อนทำงาน
- ออนไลน์ = Supabase Presence ; แถบเวลาบนมือถือ = Broadcast จากจอใหญ่

## หมายเหตุ

- เบราว์เซอร์อาจบล็อกเล่นอัตโนมัติครั้งแรก → จอใหญ่จะมีปุ่ม "แตะเพื่อเริ่มเล่น" ให้กด 1 ครั้ง
- วิดีโอที่เจ้าของห้ามฝังจะถูกข้ามไปเพลงถัดไปอัตโนมัติ
- ถ้าลืมรหัสแอดมิน: Supabase SQL Editor → `update admin_settings set value = extensions.crypt('รหัสใหม่', extensions.gen_salt('bf')) where key = 'password_hash';`

## ใช้งานระยะยาว

- **กันโปรเจกต์ Supabase ฟรีถูก pause:** `vercel.json` ตั้ง Vercel Cron เรียก `/api/keepalive` วันละครั้ง (ไม่ต้องตั้งค่าเพิ่ม)
- **ประหยัดโควตา:** มือถือ/จอใหญ่ดึงเฉพาะเพลงที่ยังไม่เล่นจบ, โพลสำรองทุก 20 วินาที (ถ้า Realtime หลุดจะโพลถี่ขึ้นเองเป็น 4 วินาที), ส่งเวลาเล่นไปมือถือทุก 6 วินาที
- **ค้นหา YouTube:** แคชผลลัพธ์ 30 นาที และพักการใช้ YouTube API 1 ชั่วโมงเมื่อโควตาหมด แล้วใช้โหมดสำรองแทน
- **ทีวีที่ไม่มีเมาส์:** ใน Chrome ตั้ง Site settings ของโดเมนนี้ให้ Sound = Allow จะเล่นอัตโนมัติโดยไม่ต้องกดปุ่ม
