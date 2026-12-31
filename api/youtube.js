/* =====================================================================
   우리 가족 허브 · 유튜브 채널 정보 자동 불러오기  (GET/POST /api/youtube · Vercel Serverless Function)
   ---------------------------------------------------------------------
   · API 키 없이 100% 무료로 유튜브 채널의 공개 정보를 읽어 와요.
       GET  /api/youtube?url=https://www.youtube.com/@joing77
       POST /api/youtube   { "url": "https://www.youtube.com/@joing77" }
   · 읽어 오는 값
       - channelId   : UC… 채널 ID
       - title       : 채널명
       - handle      : @핸들 (있으면)
       - url         : 대표 주소 (https://www.youtube.com/@handle)
       - subscribers : 구독자 수(숫자) / subscribersText : 표시용 (예: "1.06K")
       - totalVideos : 채널의 전체 동영상 수
       - uploads90d  : 최근 90일 업로드 수 (RSS 피드 최대 15건 기준, 부족하면 /videos 탭으로 보완)
       - uploads90dCapped : true면 "15개 이상"(RSS가 최대 15건까지만 보여줘서 더 있을 수 있음)
       - fetchedAt   : 불러온 시각(ISO)
   · 허용 도메인은 youtube.com / www.youtube.com / m.youtube.com / youtu.be 뿐이에요. (SSRF 방지)
   · 시청시간·쇼츠 조회수는 YouTube Studio 비공개 지표라 여기서 다루지 않아요.
   · 응답(JSON): { ok: true, ... } 또는 { ok: false, error: "친절한 한국어 메시지" }
   ===================================================================== */

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ACCEPT_LANG = 'en-US,en;q=0.9';
const ALLOWED_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'];
const PAGE_TIMEOUT_MS = 9000;
const FEED_TIMEOUT_MS = 8000;
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const RSS_MAX_ENTRIES = 15;

/* ---------------- 작은 유틸 ---------------- */
function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function errorMessage(msg, status) {
  return jsonResponse({ ok: false, error: msg }, status || 400);
}

function fmtComma(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

async function fetchWithTimeout(url, options, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, Object.assign({}, options || {}, { signal: ctrl.signal, redirect: 'follow' }));
  } finally {
    clearTimeout(timer);
  }
}

/* 입력(주소·@핸들·UC… 채널 ID)을 검증하고 유튜브에서 읽을 주소로 바꿔요. */
function normalizeInput(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return { error: '유튜브 채널 주소나 @핸들을 입력해 주세요.' };
  if (s.length > 300) return { error: '주소가 너무 길어요. 채널 주소만 넣어 주세요.' };

  /* 맨문자열 @핸들 / UC… 채널 ID */
  if (/^@[\w.\-]{2,100}$/.test(s)) {
    const handle = s.slice(0, 100);
    return { type: 'handle', handle: handle, fetchUrl: 'https://www.youtube.com/' + encodeURIComponent(handle).replace('%40', '@') };
  }
  if (/^UC[\w-]{10,60}$/.test(s)) {
    return { type: 'id', channelId: s, fetchUrl: 'https://www.youtube.com/channel/' + encodeURIComponent(s) };
  }

  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
  } catch (e) {
    return { error: '주소 형식을 읽지 못했어요. 예: https://www.youtube.com/@handle' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { error: 'http/https 주소만 불러올 수 있어요.' };
  if (u.username || u.password || (u.port && u.port !== '80' && u.port !== '443')) return { error: '올바른 YouTube 주소가 아니에요.' };
  const host = u.hostname.toLowerCase();
  if (ALLOWED_HOSTS.indexOf(host) < 0) {
    return { error: 'YouTube 주소만 불러올 수 있어요. (youtube.com · m.youtube.com · youtu.be)' };
  }
  if (host === 'youtu.be') {
    return { error: '짧은 영상 주소 말고 채널 주소를 넣어 주세요. 예: https://www.youtube.com/@handle' };
  }

  let pathname = u.pathname || '/';
  try { pathname = decodeURIComponent(pathname); } catch (e) { /* 그대로 사용 */ }

  let m = pathname.match(/^\/@([^\/?#\s]{1,100})/);
  if (m && /^[\w.\-]+$/.test(m[1])) {
    return { type: 'handle', handle: '@' + m[1], fetchUrl: 'https://www.youtube.com/@' + encodeURIComponent(m[1]) };
  }
  m = pathname.match(/^\/channel\/(UC[\w-]{10,60})/);
  if (m) {
    return { type: 'id', channelId: m[1], fetchUrl: 'https://www.youtube.com/channel/' + encodeURIComponent(m[1]) };
  }
  m = pathname.match(/^\/(c|user)\/([^\/?#\s]{1,100})/);
  if (m) {
    const kind = m[1];
    const name = m[2];
    return { type: kind, name: name, fetchUrl: 'https://www.youtube.com/' + kind + '/' + encodeURIComponent(name) };
  }
  return { error: '채널 주소가 아니에요. 예: https://www.youtube.com/@handle 또는 채널 주소의 /channel/UC…' };
}

/* html 안의 `ytInitialData = {…}` JSON을 문자열/중괄호를 세어 정확히 잘라내요. */
function extractJsonAfter(html, marker) {
  if (!html || typeof html !== 'string') return null;
  const re = new RegExp(marker + '\\s*=\\s*\\{');
  const m = re.exec(html);
  if (!m) return null;
  const start = html.indexOf('{', m.index);
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
    } else if (c === '{') {
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(html.slice(start, i + 1)); } catch (e) { return null; }
      }
    }
  }
  return null;
}

/* ---------------- 숫자 파싱 ---------------- */
const EN_MULT = { thousand: 1e3, million: 1e6, billion: 1e9, k: 1e3, m: 1e6, b: 1e9 };
const KO_MULT = { '천': 1e3, '만': 1e4, '억': 1e8 };
const EN_SUFFIX = { thousand: 'K', million: 'M', billion: 'B', k: 'K', m: 'M', b: 'B' };

function parseCompactNumber(numStr, unit) {
  const n = parseFloat(String(numStr).replace(/,/g, ''));
  if (!isFinite(n)) return null;
  const mult = unit ? (EN_MULT[String(unit).toLowerCase()] || KO_MULT[unit] || 1) : 1;
  return Math.round(n * mult);
}

/* "1.06 thousand subscribers, 183 videos" / "구독자 1.06천명 및 동영상 183개" / "1,060 subscribers" /
   "No subscribers" 같은 문구에서 구독자 수를 읽어요. */
function parseSubscribersFromLabel(label) {
  const s = String(label || '');
  if (!s) return null;
  if (/no subscribers|구독자 없음/i.test(s)) return { subscribers: 0, text: '0' };

  let m = s.match(/([\d.,]+)\s*(thousand|million|billion|[KMB])?\s*subscribers?/i);
  if (m) {
    const unit = m[2] || '';
    const val = parseCompactNumber(m[1], unit);
    if (val == null) return null;
    const text = unit ? (m[1] + (EN_SUFFIX[unit.toLowerCase()] || unit)) : fmtComma(val);
    return { subscribers: val, text: text };
  }
  m = s.match(/구독자\s*([\d.,]+)\s*(천|만|억)?\s*명?/);
  if (m) {
    const unit = m[2] || '';
    const val = parseCompactNumber(m[1], unit);
    if (val == null) return null;
    return { subscribers: val, text: m[1] + unit };
  }
  m = s.match(/([\d.,]+)\s*(천|만|억)\s*명/);
  if (m) {
    const val = parseCompactNumber(m[1], m[2]);
    if (val != null) return { subscribers: val, text: m[1] + m[2] };
  }
  return null;
}

function parseVideosFromLabel(label) {
  const s = String(label || '');
  if (!s) return null;
  let m = s.match(/([\d.,]+)\s*(thousand|million|billion|[KMB])?\s*videos?/i);
  if (m) {
    const val = parseCompactNumber(m[1], m[2] || '');
    if (val != null) return val;
  }
  m = s.match(/동영상\s*([\d.,]+)\s*(천|만|억)?\s*개/);
  if (m) {
    const val = parseCompactNumber(m[1], m[2] || '');
    if (val != null) return val;
  }
  return null;
}

function extractHandleFromUrl(u) {
  try {
    const p = new URL(u).pathname;
    const m = p.match(/^\/@([^\/]+)/);
    return m ? '@' + decodeURIComponent(m[1]) : '';
  } catch (e) { return ''; }
}

/* 채널 페이지의 ytInitialData에서 채널 정보를 읽어요. */
function parseChannelPage(html, finalUrl) {
  const data = extractJsonAfter(html, 'ytInitialData');
  if (!data) return null;
  const md = (data.metadata && data.metadata.channelMetadataRenderer) || null;
  if (!md || !md.externalId) return null;

  const channelId = String(md.externalId || '').trim();
  let title = String(md.title || '').trim();
  if (!title) {
    try { title = String(data.microformat.microformatDataRenderer.title || '').trim(); } catch (e) { /* ignore */ }
  }

  const vanity = md.vanityChannelUrl || (Array.isArray(md.ownerUrls) && md.ownerUrls[0]) || '';
  const handle = extractHandleFromUrl(vanity) || extractHandleFromUrl(finalUrl);

  /* header > pageHeaderRenderer > ... metadataRows -> metadataParts */
  let subscribers = null, subscribersText = '', totalVideos = null;
  const parts = [];
  try {
    const rows = data.header.pageHeaderRenderer.content.pageHeaderViewModel.metadata.contentMetadataViewModel.metadataRows || [];
    rows.forEach(row => (row.metadataParts || []).forEach(p => parts.push(p)));
  } catch (e) { /* 구조가 다르면 아래에서 null로 남아요 */ }

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i] || {};
    const a11y = String(p.accessibilityLabel || '');
    const label = a11y || ((p.text && p.text.content) || '');
    if (subscribers == null) {
      const sub = parseSubscribersFromLabel(label);
      if (sub) { subscribers = sub.subscribers; subscribersText = sub.text; }
    }
    if (totalVideos == null) {
      const vids = parseVideosFromLabel(label);
      if (vids != null) totalVideos = vids;
    }
  }

  /* 예전 레이아웃(c4TabbedHeaderRenderer)으로 내려오는 경우의 보완 */
  try {
    const legacy = data.header.c4TabbedHeaderRenderer;
    if (legacy) {
      if (!title && legacy.title) title = String(legacy.title);
      if (subscribers == null && legacy.subscriberCountText) {
        const t = legacy.subscriberCountText.simpleText || (legacy.subscriberCountText.runs || []).map(r => r.text).join('');
        const sub = parseSubscribersFromLabel(t);
        if (sub) { subscribers = sub.subscribers; subscribersText = sub.text; }
      }
      if (totalVideos == null && legacy.videosCountText) {
        const t = legacy.videosCountText.simpleText || (legacy.videosCountText.runs || []).map(r => r.text).join('');
        const vids = parseVideosFromLabel(t);
        if (vids != null) totalVideos = vids;
      }
    }
  } catch (e) { /* ignore */ }

  return {
    channelId: channelId,
    title: title,
    handle: handle,
    subscribers: subscribers,
    subscribersText: subscribersText,
    totalVideos: totalVideos
  };
}

/* ---------------- 최근 90일 업로드 수 ----------------
   ① RSS 피드(정확한 발행 시각, 최대 15건)를 먼저 시도하고
   ② RSS가 막히면 채널의 /videos 탭(상대 시각 표시)으로 보완해요. */
async function fetchUploadsFromRss(channelId) {
  const url = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(channelId);
  let res;
  try {
    res = await fetchWithTimeout(url, {
      headers: {
        'User-Agent': DESKTOP_UA,
        'Accept-Language': ACCEPT_LANG,
        'Accept': 'application/atom+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, FEED_TIMEOUT_MS);
  } catch (e) { return null; }
  if (!res.ok) return null;
  let xml = '';
  try { xml = await res.text(); } catch (e) { return null; }

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  if (!entries.length) return { uploads90d: 0, capped: false, source: 'rss' };
  const now = Date.now();
  const times = [];
  let in90 = 0;
  entries.forEach(e => {
    const m = e.match(/<published>([^<]+)<\/published>/);
    if (!m) return;
    const t = Date.parse(m[1]);
    if (!isFinite(t)) return;
    times.push(t);
    if (now - t <= NINETY_DAYS_MS && t <= now + 24 * 60 * 60 * 1000) in90++;
  });
  if (!times.length) return { uploads90d: 0, capped: false, source: 'rss' };
  const oldest = Math.min.apply(null, times);
  const capped = entries.length >= RSS_MAX_ENTRIES && (now - oldest <= NINETY_DAYS_MS);
  return { uploads90d: in90, capped: capped, source: 'rss' };
}

/* "4d ago" / "2w ago" / "1mo ago" / "3mo ago" / "1y ago" / "4일 전" / "2주 전" → 일수(근사) */
function parseRelativeDays(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return null;
  if (/just now|방금/.test(s)) return 0;
  let m = s.match(/^(\d+)\s*(second|sec|minute|min|hour|day|week|month|year)s?\s*ago$/);
  if (m) {
    const u = m[2];
    const d = (u === 'day') ? 1 : (u === 'week') ? 7 : (u === 'month') ? 30 : (u === 'year') ? 365 : 0;
    return Number(m[1]) * d;
  }
  m = s.match(/^(\d+)\s*(s|m|h|d|w|mo|y)\s*ago$/);
  if (m) {
    const u = m[2];
    const d = (u === 'd') ? 1 : (u === 'w') ? 7 : (u === 'mo') ? 30 : (u === 'y') ? 365 : 0;
    return Number(m[1]) * d;
  }
  m = s.match(/(\d+)\s*(초|분|시간|일|주|개월|달|년)\s*전/);
  if (m) {
    const u = m[2];
    const d = (u === '일') ? 1 : (u === '주') ? 7 : (u === '개월' || u === '달') ? 30 : (u === '년') ? 365 : 0;
    return Number(m[1]) * d;
  }
  return null;
}

async function fetchUploadsFromVideosTab(handle, channelId) {
  const base = handle ? ('https://www.youtube.com/' + encodeURIComponent(handle).replace('%40', '@')) : ('https://www.youtube.com/channel/' + encodeURIComponent(channelId));
  let res;
  try {
    res = await fetchWithTimeout(base + '/videos', {
      headers: {
        'User-Agent': DESKTOP_UA,
        'Accept-Language': ACCEPT_LANG,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, PAGE_TIMEOUT_MS);
  } catch (e) { return null; }
  if (!res.ok) return null;
  let html = '';
  try { html = await res.text(); } catch (e) { return null; }
  const data = extractJsonAfter(html, 'ytInitialData');
  if (!data) return null;

  const items = [];
  try {
    const tabs = data.contents.twoColumnBrowseResultsRenderer.tabs || [];
    const sel = tabs.map(t => t.tabRenderer).filter(t => t && t.selected)[0];
    const contents = (sel && sel.content && sel.content.richGridRenderer && sel.content.richGridRenderer.contents) || [];
    contents.forEach(it => {
      const lv = it.richItemRenderer && it.richItemRenderer.content && it.richItemRenderer.content.lockupViewModel;
      if (!lv) return;
      const md = (lv.metadata && lv.metadata.lockupMetadataViewModel) || {};
      const rows = (md.metadata && md.metadata.contentMetadataViewModel && md.metadata.contentMetadataViewModel.metadataRows) || [];
      const texts = [];
      rows.forEach(r => (r.metadataParts || []).forEach(p => {
        const t = p.text && p.text.content;
        if (t) texts.push(String(t));
      }));
      items.push(texts);
    });
  } catch (e) { return null; }
  if (!items.length) return { uploads90d: 0, capped: false, source: 'videos' };

  let in90 = 0, sawOlder = false, sawTime = false;
  items.forEach(texts => {
    let days = null;
    for (let i = 0; i < texts.length; i++) {
      const d = parseRelativeDays(texts[i]);
      if (d != null) { days = d; break; }
    }
    if (days == null) return;
    sawTime = true;
    if (days <= 90) in90++; else sawOlder = true;
  });
  if (!sawTime) return null;
  /* 90일보다 오래된 영상이 보일 때까지는 더 있을 수 있어요(한 화면에 약 20~30개) */
  return { uploads90d: in90, capped: !sawOlder, source: 'videos' };
}

/* ---------------- 요청 처리 ---------------- */
export async function handleYoutube(request) {
  const method = String(request.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    return errorMessage('GET 또는 POST 요청만 지원해요.', 405);
  }

  let raw = '';
  try {
    if (method === 'GET') {
      const sp = new URL(request.url).searchParams;
      raw = sp.get('url') || sp.get('channel') || sp.get('channel_url') || '';
    } else {
      const txt = await request.text();
      if (txt) {
        try {
          const body = JSON.parse(txt) || {};
          raw = body.url || body.channel || body.channelUrl || body.channel_url || '';
        } catch (e) {
          raw = txt.trim();
        }
      }
    }
  } catch (e) {
    return errorMessage('요청을 읽지 못했어요. 주소(url)를 다시 확인해 주세요.', 400);
  }

  const target = normalizeInput(raw);
  if (target.error) return errorMessage(target.error, 400);

  /* ① 채널 페이지 읽기 */
  let res;
  try {
    res = await fetchWithTimeout(target.fetchUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        'Accept-Language': ACCEPT_LANG,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }, PAGE_TIMEOUT_MS);
  } catch (e) {
    const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e)));
    return errorMessage(aborted
      ? 'YouTube 응답이 너무 늦어요. 잠시 후 다시 시도해 주세요.'
      : 'YouTube에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', aborted ? 504 : 502);
  }
  if (res.status === 404) return errorMessage('채널을 찾을 수 없어요. 주소(@핸들)나 채널 ID를 확인해 주세요.', 404);
  if (!res.ok) {
    if (res.status === 429) return errorMessage('YouTube가 잠시 요청을 제한하고 있어요. 1~2분 뒤 다시 시도해 주세요.', 429);
    return errorMessage('YouTube 페이지를 불러오지 못했어요. (HTTP ' + res.status + ') 잠시 후 다시 시도해 주세요.', 502);
  }

  let html = '';
  try { html = await res.text(); } catch (e) {
    return errorMessage('YouTube 페이지를 읽지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
  }

  const info = parseChannelPage(html, res.url || target.fetchUrl);
  if (!info) return errorMessage('채널 정보를 찾지 못했어요. 채널 주소(@핸들)를 확인해 주세요.', 404);

  /* ② 최근 90일 업로드 수: RSS 먼저 → 안 되면 /videos 탭 → 둘 다 실패하면 잠깐 쉬었다가 한 번 더 */
  let up = null;
  try { up = await fetchUploadsFromRss(info.channelId); } catch (e) { up = null; }
  if (!up) {
    try { up = await fetchUploadsFromVideosTab(info.handle, info.channelId); } catch (e) { up = null; }
  }
  if (!up) {
    await new Promise(resolve => setTimeout(resolve, 350));
    try { up = await fetchUploadsFromRss(info.channelId); } catch (e) { up = null; }
  }
  if (!up) {
    try { up = await fetchUploadsFromVideosTab(info.handle, info.channelId); } catch (e) { up = null; }
  }

  const canonicalUrl = info.handle
    ? ('https://www.youtube.com/' + info.handle)
    : ('https://www.youtube.com/channel/' + info.channelId);

  return jsonResponse({
    ok: true,
    channelId: info.channelId,
    title: info.title,
    handle: info.handle,
    url: canonicalUrl,
    subscribers: info.subscribers,
    subscribersText: info.subscribersText,
    totalVideos: info.totalVideos,
    uploads90d: up ? up.uploads90d : null,
    uploads90dCapped: up ? !!up.capped : false,
    uploads90dSource: up ? up.source : 'none',
    fetchedAt: new Date().toISOString()
  }, 200);
}

/* ---------------- Vercel Serverless Function 진입점 ---------------- */
export default async function handler(req, res) {
  const method = String(req.method || 'GET').toUpperCase();
  let targetUrl = 'https://family-hub.local/api/youtube';
  try {
    targetUrl = new URL(req.url || '/api/youtube', 'https://family-hub.local').toString();
  } catch (e) { /* ignore */ }
  let body;
  if (method === 'POST') {
    let raw = req.body;
    if (raw === undefined || raw === null) raw = '';
    if (typeof raw !== 'string') raw = JSON.stringify(raw);
    body = raw;
  }
  const request = new Request(targetUrl, {
    method: method,
    headers: { 'Content-Type': String((req.headers && req.headers['content-type']) || 'application/json') },
    body: body
  });
  const out = await handleYoutube(request);
  const txt = await out.text();
  res.status(out.status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(txt);
}

/* 테스트용 (Vercel 런타임에는 영향 없음) */
export const __test = { normalizeInput, extractJsonAfter, parseSubscribersFromLabel, parseVideosFromLabel, parseRelativeDays, parseChannelPage };
