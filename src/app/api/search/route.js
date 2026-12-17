import { NextResponse } from 'next/server';

// ฟังก์ชันฝั่งเซิร์ฟเวอร์: ค้นหา/ดึงข้อมูลวิดีโอ YouTube

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function extractVideoId(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.split('/')[1];
      return /^[\w-]{11}$/.test(id || '') ? id : null;
    }
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (/^[\w-]{11}$/.test(v || '')) return v;
      const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/);
      if (m) return m[1];
    }
  } catch {}
  return null;
}

function parseISODuration(iso) {
  const m = String(iso || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return '';
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const s = Number(m[3] || 0);
  if (!h && !min && !s) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(min)}:${pad(s)}` : `${min}:${pad(s)}`;
}

const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

// ---------- โหมดหลัก: YouTube Data API v3 ----------
async function apiVideos(ids, key) {
  const url =
    'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status' +
    `&id=${ids.join(',')}&key=${key}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`youtube api ${res.status}`);
  const data = await res.json();
  return (data.items || [])
    .filter((v) => v.status?.embeddable !== false)
    .map((v) => ({
      youtube_id: v.id,
      title: v.snippet?.title || '',
      thumbnail: v.snippet?.thumbnails?.medium?.url || thumb(v.id),
      duration: parseISODuration(v.contentDetails?.duration),
      channel: v.snippet?.channelTitle || '',
    }));
}

async function apiSearch(q, key) {
  const url =
    'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=12' +
    '&videoEmbeddable=true&safeSearch=none' +
    `&q=${encodeURIComponent(q)}&key=${key}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`youtube api ${res.status}`);
  const data = await res.json();
  const ids = (data.items || []).map((i) => i.id?.videoId).filter(Boolean);
  if (!ids.length) return [];
  const details = await apiVideos(ids, key);
  const byId = new Map(details.map((d) => [d.youtube_id, d]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

// ---------- โหมดสำรอง: อ่านหน้าผลการค้นหา (ไม่ต้องใช้ API key) ----------
function collectRenderers(node, out) {
  if (!node || typeof node !== 'object' || out.length >= 12) return;
  if (Array.isArray(node)) {
    for (const n of node) collectRenderers(n, out);
    return;
  }
  if (node.videoRenderer?.videoId) out.push(node.videoRenderer);
  for (const k of Object.keys(node)) {
    if (k === 'videoRenderer') continue;
    collectRenderers(node[k], out);
  }
}

async function scrapeSearch(q) {
  const res = await fetch(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=th&gl=TH`,
    {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'th,en;q=0.8',
        Cookie: 'CONSENT=YES+1; SOCS=CAI',
      },
      cache: 'no-store',
    }
  );
  if (!res.ok) throw new Error(`youtube page ${res.status}`);
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/s);
  if (!m) return [];
  const data = JSON.parse(m[1]);
  const found = [];
  collectRenderers(data, found);
  return found
    .filter((v) => v.lengthText?.simpleText) // ตัด live / ที่ไม่มีความยาว
    .map((v) => ({
      youtube_id: v.videoId,
      title: (v.title?.runs || []).map((r) => r.text).join('') || '',
      thumbnail: thumb(v.videoId),
      duration: v.lengthText.simpleText,
      channel: (v.ownerText?.runs || []).map((r) => r.text).join(''),
    }));
}

// ถ้า API ตอบ 400/403/429 (โควตาหมด/คีย์ผิด) จะพักการใช้ API 1 ชั่วโมง แล้วใช้โหมดสำรองแทน
let apiBlockedUntil = 0;

async function searchYouTube(q) {
  const key = process.env.YOUTUBE_API_KEY;
  if (key && Date.now() > apiBlockedUntil) {
    try {
      return await apiSearch(q, key);
    } catch (e) {
      if (/ (400|403|429)$/.test(String(e.message))) apiBlockedUntil = Date.now() + 60 * 60 * 1000;
    }
  }
  return scrapeSearch(q);
}

// ---------- ดึงข้อมูลจากลิงก์ที่วาง ----------
async function oembed(id) {
  const res = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`,
    { cache: 'no-store' }
  );
  if (!res.ok) return null; // วิดีโอส่วนตัว/ถูกลบ/ห้ามฝัง
  const d = await res.json();
  return {
    youtube_id: id,
    title: d.title || '',
    thumbnail: d.thumbnail_url || thumb(id),
    duration: '',
    channel: d.author_name || '',
  };
}

async function getVideo(id) {
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    try {
      const [v] = await apiVideos([id], key);
      if (v) return v;
    } catch (e) {}
  }
  return oembed(id);
}

// ===================== Route: GET /api/search?q=ชื่อเพลง หรือ ลิงก์ YouTube =====================
// แคชผลค้นหา: ในหน่วยความจำ (30 นาที) + CDN ของ Vercel (s-maxage) → คำค้นเดิมจากหลายคนไม่กินโควตาซ้ำ
const cache = new Map();
const TTL = 30 * 60 * 1000;
const CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' };

export async function GET(request) {
  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 200);
  if (q.length < 2) return NextResponse.json({ results: [] });

  const ck = q.toLowerCase().replace(/\s+/g, ' ');
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) {
    return NextResponse.json({ results: hit.results }, { headers: CACHE_HEADERS });
  }

  try {
    const id = extractVideoId(q);
    let results;
    if (id) {
      const v = await getVideo(id);
      results = v ? [v] : [];
    } else {
      results = await searchYouTube(q);
    }
    if (results.length) {
      cache.set(ck, { at: Date.now(), results });
      if (cache.size > 300) cache.delete(cache.keys().next().value);
      return NextResponse.json({ results }, { headers: CACHE_HEADERS });
    }
    return NextResponse.json({ results });
  } catch (e) {
    return NextResponse.json({ results: [], error: 'search_failed' }, { status: 502 });
  }
}
