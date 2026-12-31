/* =====================================================================
   우리 가족 허브 · app.js
   ---------------------------------------------------------------------
   · 빌드 없이 바로 실행되는 순수 JavaScript (index.html 에서 불러요)
   · 탭: 채팅 · 일정 · 투표 · 할 일 · 게임 · 유튜브 · 학습 · AI (+ 설정)
   · 저장 방식 2가지
       1) 로컬 체험 모드 (기본): 브라우저 localStorage 에 저장
       2) Supabase 실시간 모드: config.js 에 주소/키를 채우면 켜져요
   · 우리 집 AI: 배포된 /api/chat (Gemini 프록시)을 부르고,
     로컬 파일·localhost 에서는 가족 데이터를 직접 계산한 체험(데모) 답변을 돌려줘요.
   ===================================================================== */
(function () {
  'use strict';

  /* ===================================================================
     1. 설정 · 상수
     =================================================================== */
  const CFG = window.FAMILY_HUB_CONFIG || {};
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const FAMILY_CODE = String(CFG.FAMILY_CODE || '').trim() || 'our-family';

  const TABS = [
    { id: 'chat', label: '채팅', emoji: '💬' },
    { id: 'ai', label: 'AI', emoji: '🤖' },
    { id: 'dates', label: '일정', emoji: '📅' },
    { id: 'chores', label: '할 일', emoji: '✅' },
    { id: 'study', label: '학습', emoji: '📚' },
    { id: 'youtube', label: '유튜브', emoji: '📺' },
    { id: 'games', label: '게임', emoji: '🎮' },
    { id: 'polls', label: '투표', emoji: '🍽️' }
  ];

  const STATUSES = [
    { id: 'idea', label: '아이디어', emoji: '💡', color: '#F59E0B' },
    { id: 'making', label: '만들기', emoji: '🛠️', color: '#3B82F6' },
    { id: 'test', label: '테스트', emoji: '🧪', color: '#8B5CF6' },
    { id: 'done', label: '완료', emoji: '🎉', color: '#10B981' }
  ];
  const STATUS_MAP = {};
  STATUSES.forEach(s => { STATUS_MAP[s.id] = s; });

  const DEFAULT_MEMBERS = [
    { name: '엄마', emoji: '🌷', color: '#E8618C' },
    { name: '아빠', emoji: '🧢', color: '#3B82F6' },
    { name: '첫째', emoji: '🦊', color: '#F59E0B' },
    { name: '둘째', emoji: '🐰', color: '#8B5CF6' },
    { name: '셋째', emoji: '🐥', color: '#10B981' }
  ];

  const COLOR_PRESETS = ['#E8618C', '#F26B4D', '#F59E0B', '#EAB308', '#10B981', '#14B8A6', '#3B82F6', '#6366F1', '#8B5CF6', '#A855F7', '#64748B'];
  const EMOJI_PRESETS = ['🌷', '🧢', '🦊', '🐰', '🐥', '👩', '👨', '👧', '👦', '🧒', '👶', '👵', '👴', '🐻', '🐼', '🐨', '🐯', '🦁', '🐶', '🐱', '🌟', '🍀', '🎈', '🚀', '⚽', '🎨', '🎮', '📚', '🎵', '🍕', '🍓', '🐣', '🐵', '🐒', '🐧', '🐸', '🐹'];

  /* ---------- 채팅 미디어(사진·파일) 설정 ----------
     · Supabase Storage 공개 버킷 chat-media (10MB 제한, family_code 폴더 안에 저장)
     · 사진은 브라우저 <canvas>로 최대 1600px · JPEG 0.82 품질로 자동 압축 */
  const CHAT_MEDIA_BUCKET = 'chat-media';
  const CHAT_FILE_MAX = 10 * 1024 * 1024;
  const IMG_MAX_DIM = 1600;
  const IMG_JPEG_QUALITY = 0.82;
  const DANGEROUS_EXT = ['exe', 'apk', 'aab', 'bat', 'cmd', 'com', 'msi', 'scr', 'sh', 'bash', 'ps1', 'vbs', 'vbe', 'js', 'mjs', 'cjs', 'jar', 'hta', 'dll', 'reg', 'lnk', 'pif', 'wsf', 'wsh', 'app', 'dmg'];

  /* 이모지 피커 내장 목록 (외부 CDN 없음) — 자주 탭은 최근에 고른 이모지가 자동으로 쌓여요 */
  function emojiList(str) { return String(str || '').trim().split(/\s+/); }
  const EMOJI_DEFAULT_RECENT = emojiList('❤️ 😂 😊 👍 🙏 🥰 😍 😘 🎉 🔥 ✨ 😭');
  const EMOJI_CATEGORIES = [
    { id: 'recent', label: '자주', emojis: [] },
    { id: 'face', label: '표정', emojis: emojiList('😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤪 🤓 😎 🥳 😏 😔 😢 😭 😤 😡 🤯 😱 😳 🤔 🤫 😴 🥺 😣') },
    { id: 'heart', label: '하트', emojis: emojiList('❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💕 💞 💓 💗 💖 💝 💔 💯') },
    { id: 'hand', label: '손', emojis: emojiList('👍 👎 👏 🙌 🙏 🤝 👌 ✌️ 🤞 👋 ✋ 👊 ✊ 🤜 🤛 💪 🫰 🫶 👉 👈 👆 👇') },
    { id: 'animal', label: '동물', emojis: emojiList('🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦄 🐝 🐞 🦋 🐢 🐬 🐳') },
    { id: 'food', label: '음식', emojis: emojiList('🍎 🍓 🍊 🍋 🍉 🍇 🍕 🍔 🍟 🍗 🍜 🍣 🍱 🍰 🎂 🍪 🍫 🍦 ☕ 🍵 🥤 🍺 🍷') },
    { id: 'party', label: '축하', emojis: emojiList('🎉 🎊 🎈 🎁 🌟 ✨ 💫 🎆 🎇 🏆 🥇 👑 🎀 🎵 🎶 💐 🌹 🌺 🌸 🌻') },
    { id: 'life', label: '생활', emojis: emojiList('🏠 🏡 🚗 🚌 🚇 ✈️ 🚀 🏫 📚 ✏️ 📝 ✅ ❌ ⭕ ❗ ❓ 💡 🔔 ⏰ 📅 📌 📎 💰 🛒 🧹 🧺 🛏️ 🚿 🍳 ☀️ 🌤️ ☁️ 🌈 ❄️ 🌙 ⭐ 🔥 💧') }
  ];

  /* 단독 이모지 판별용 (1~3개, 공백 제외) — 유니코드 속성 미지원 브라우저에서는 조용히 비활성 */
  let EMOJI_GRAPHEME_RE = null;
  try {
    EMOJI_GRAPHEME_RE = new RegExp('^(?:(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator})(?:[\\uFE0E\\uFE0F\\u20E3\\u200D\\u{1F3FB}-\\u{1F3FF}]|\\p{Extended_Pictographic}|\\p{Regional_Indicator})*|[0-9#*]\\uFE0F?\\u20E3)$', 'u');
  } catch (e) { EMOJI_GRAPHEME_RE = null; }

  /* 대한민국 법정 공휴일 · 대체공휴일 (2026 ~ 2028)
     출처: 우주항공청 「2027년 월력요항」 · 한국천문연구원 달력자료(2026·2027·2028)
     · 2026-04-30 「관공서의 공휴일에 관한 규정」 개정으로 노동절(5/1)·제헌절(7/17)도 공휴일(+대체공휴일)
     · 설날·추석 연휴는 일요일과 겹칠 때만, 국경일·부처님오신날·노동절·어린이날·성탄절은 토/일요일과 겹칠 때 대체공휴일
     · 2028년은 아직 월력요항 발표 전이라 한국천문연구원 달력자료 기준(확정 시 바뀔 수 있음)
     ※ 칸 안에는 짧은 이름(KR_HOLIDAYS), 날짜 상세 배지에는 자세한 이름(KR_HOLIDAY_NOTE)을 써요. */
  const KR_HOLIDAYS = {
    // 2026년 (병오년)
    '2026-01-01': '신정',
    '2026-02-16': '설 연휴',
    '2026-02-17': '설날',
    '2026-02-18': '설 연휴',
    '2026-03-01': '삼일절',
    '2026-03-02': '대체공휴일',
    '2026-05-01': '노동절',
    '2026-05-05': '어린이날',
    '2026-05-24': '부처님 오신 날',
    '2026-05-25': '대체공휴일',
    '2026-06-03': '지방선거',
    '2026-06-06': '현충일',
    '2026-07-17': '제헌절',
    '2026-08-15': '광복절',
    '2026-08-17': '대체공휴일',
    '2026-09-24': '추석 연휴',
    '2026-09-25': '추석',
    '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절',
    '2026-10-05': '대체공휴일',
    '2026-10-09': '한글날',
    '2026-12-25': '성탄절',
    // 2027년 (정미년) — 2027년 월력요항 기준 (대체공휴일 7일)
    '2027-01-01': '신정',
    '2027-02-06': '설 연휴',
    '2027-02-07': '설날',
    '2027-02-08': '설 연휴',
    '2027-02-09': '대체공휴일',
    '2027-03-01': '삼일절',
    '2027-05-01': '노동절',
    '2027-05-03': '대체공휴일',
    '2027-05-05': '어린이날',
    '2027-05-13': '부처님 오신 날',
    '2027-06-06': '현충일',
    '2027-07-17': '제헌절',
    '2027-07-19': '대체공휴일',
    '2027-08-15': '광복절',
    '2027-08-16': '대체공휴일',
    '2027-09-14': '추석 연휴',
    '2027-09-15': '추석',
    '2027-09-16': '추석 연휴',
    '2027-10-03': '개천절',
    '2027-10-04': '대체공휴일',
    '2027-10-09': '한글날',
    '2027-10-11': '대체공휴일',
    '2027-12-25': '성탄절',
    '2027-12-27': '대체공휴일',
    // 2028년 (무신년) — 한국천문연구원 달력자료 기준
    '2028-01-01': '신정',
    '2028-01-26': '설 연휴',
    '2028-01-27': '설날',
    '2028-01-28': '설 연휴',
    '2028-03-01': '삼일절',
    '2028-04-12': '국회의원 선거',
    '2028-05-01': '노동절',
    '2028-05-02': '부처님 오신 날',
    '2028-05-05': '어린이날',
    '2028-06-06': '현충일',
    '2028-07-17': '제헌절',
    '2028-08-15': '광복절',
    '2028-10-02': '추석 연휴',
    '2028-10-03': '추석·개천절',
    '2028-10-04': '추석 연휴',
    '2028-10-05': '대체공휴일',
    '2028-10-09': '한글날',
    '2028-12-25': '성탄절'
  };
  /* 날짜 상세 영역 배지에 보여 줄 자세한 이름 (칸 이름이 짧을 때만 지정) */
  const KR_HOLIDAY_NOTE = {
    '2026-03-02': '대체공휴일(삼일절)',
    '2026-05-25': '대체공휴일(부처님오신날)',
    '2026-06-03': '전국동시지방선거',
    '2026-08-17': '대체공휴일(광복절)',
    '2026-10-05': '대체공휴일(개천절)',
    '2027-02-09': '대체공휴일(설날)',
    '2027-05-03': '대체공휴일(노동절)',
    '2027-07-19': '대체공휴일(제헌절)',
    '2027-08-16': '대체공휴일(광복절)',
    '2027-10-04': '대체공휴일(개천절)',
    '2027-10-11': '대체공휴일(한글날)',
    '2027-12-27': '대체공휴일(성탄절)',
    '2028-10-03': '추석·개천절',
    '2028-10-05': '대체공휴일(추석)',
    '2028-04-12': '국회의원선거'
  };
  function holidayShort(ds) { return KR_HOLIDAYS[ds] || ''; }
  function holidayNote(ds) { return KR_HOLIDAY_NOTE[ds] || KR_HOLIDAYS[ds] || ''; }

  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const WEEK_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const DAY_LABELS = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금', sat: '토', sun: '일' };
  const DAY_KEYS_BY_INDEX = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  const PHONE_KINDS = [
    { id: 'english', label: '전화영어', emoji: '📞', color: '#3B82F6' },
    { id: 'korean', label: '전화국어', emoji: '📖', color: '#8B5CF6' },
    { id: 'other', label: '기타', emoji: '🎧', color: '#64748B' }
  ];
  const PHONE_KIND_MAP = {};
  PHONE_KINDS.forEach(k => { PHONE_KIND_MAP[k.id] = k; });

  const TABLES = ['family_members', 'messages', 'events', 'restaurant_polls', 'poll_options', 'poll_votes', 'chores', 'game_tasks', 'youtube_channels', 'academy_schedules', 'phone_classes', 'math_progress'];
  const CONTENT_TABLES = TABLES.filter(t => t !== 'family_members');

  const STORAGE_DATA_KEY = 'family-hub:data:v1';
  const STORAGE_SETTINGS_KEY = 'family-hub:settings:v1';
  const STORAGE_AI_CHAT_KEY = 'family-hub:ai-chat:v1';
  const SESSION_UNLOCK_KEY = 'family-hub:unlocked';

  /* AI 추천 질문 칩은 제거됨 (사용자 요청: 예시 같은 건 없애줘) */

  const GHOST_MEMBER = { id: '__ghost', name: '나간 멤버', emoji: '👤', color: '#9CA3AF' };

  /* ===================================================================
     2. 유틸리티
     =================================================================== */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  const escAttr = esc;

  function hexToRgba(hex, a) {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = 'F26B4D';
    const n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ', ' + a + ')';
  }

  function darken(hex, amount) {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = 'F26B4D';
    const n = parseInt(h, 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r * (1 - amount)); g = Math.round(g * (1 - amount)); b = Math.round(b * (1 - amount));
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function toDateStr(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fromDateStr(s) {
    const parts = String(s || '').split('-').map(Number);
    const y = parts[0] || 1970, m = parts[1] || 1, d = parts[2] || 1;
    return new Date(y, m - 1, d);
  }
  function todayStr() { return toDateStr(new Date()); }
  function addDaysStr(dateStr, n) { const d = fromDateStr(dateStr); d.setDate(d.getDate() + n); return toDateStr(d); }
  function nowISO() { return new Date().toISOString(); }
  function nowMs() { return Date.now(); }
  function dayKeyOfDate(d) { return DAY_KEYS_BY_INDEX[d.getDay()]; }
  function todayDayKey() { return dayKeyOfDate(new Date()); }

  function fmtKoreanDate(dateStr, withYear) {
    const d = fromDateStr(dateStr);
    return (withYear ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEKDAYS[d.getDay()] + '요일';
  }
  function fmtDateShort(val) {
    if (!val) return '—';
    const ds = String(val).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return '—';
    const d = fromDateStr(ds);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function relativeDayLabel(dateStr) {
    const t = todayStr();
    if (dateStr === t) return '오늘';
    if (dateStr === addDaysStr(t, 1)) return '내일';
    if (dateStr === addDaysStr(t, -1)) return '어제';
    return fmtKoreanDate(dateStr);
  }
  function fmtTime12(hhmm) {
    if (!hhmm) return '';
    const parts = String(hhmm).split(':');
    const h = parseInt(parts[0], 10) || 0;
    const mm = parts[1] || '00';
    const ampm = h < 12 ? '오전' : '오후';
    let hh = h % 12; if (hh === 0) hh = 12;
    return ampm + ' ' + hh + ':' + mm;
  }
  function fmtTimeParts(hhmm) {
    if (!hhmm) return { ampm: '', hhmm: '종일' };
    const parts = String(hhmm).split(':');
    const h = parseInt(parts[0], 10) || 0;
    const mm = parts[1] || '00';
    const ampm = h < 12 ? '오전' : '오후';
    let hh = h % 12; if (hh === 0) hh = 12;
    return { ampm: ampm, hhmm: hh + ':' + mm };
  }
  function fmtTimeHM(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const h = d.getHours();
    const ampm = h < 12 ? '오전' : '오후';
    let hh = h % 12; if (hh === 0) hh = 12;
    return ampm + ' ' + hh + ':' + pad2(d.getMinutes());
  }

  function fmtNum(n) {
    const v = Number(n) || 0;
    try { return v.toLocaleString('ko-KR', { maximumFractionDigits: 1 }); }
    catch (e) { return String(v); }
  }
  function trimZero(v) { return String(Math.round(v * 10) / 10); }
  function formatCount(n) {
    n = Number(n) || 0;
    const abs = Math.abs(n);
    if (abs >= 100000000) return trimZero(n / 100000000) + '억';
    if (abs >= 10000) return trimZero(n / 10000) + '만';
    return n.toLocaleString('ko-KR');
  }
  function parseNumberInput(raw) {
    let s = String(raw == null ? '' : raw).trim().replace(/,/g, '').replace(/\s/g, '');
    if (!s) return 0;
    let mult = 1;
    if (s.endsWith('억')) { mult = 100000000; s = s.slice(0, -1); }
    else if (s.endsWith('만')) { mult = 10000; s = s.slice(0, -1); }
    else if (s.endsWith('천')) { mult = 1000; s = s.slice(0, -1); }
    s = s.replace(/(명|회|시간|개)$/, '');
    const v = parseFloat(s.replace(/[^0-9.\-]/g, ''));
    if (!isFinite(v) || v < 0) return 0;
    return Math.round(v * mult * 100) / 100;
  }

  function uid() {
    try { if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID(); } catch (e) { /* fallthrough */ }
    const bytes = new Uint8Array(16);
    try { if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes); else throw new Error('no crypto'); }
    catch (e) { for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256); }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  /* 간단 가족 PIN 용 해시 (진짜 보안이 아닌 "장난 방지 커튼" 수준이에요) */
  function hashPin(pin, salt) {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    const s = String(salt || '') + ':' + String(pin || '') + ':family-hub';
    for (let i = 0; i < s.length; i++) {
      h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 = (Math.imul(h2 ^ s.charCodeAt(i), 2654435761)) >>> 0;
    }
    return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
  }

  function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function matches(row, match) {
    return Object.keys(match).every(k => row[k] === match[k]);
  }
  function safeUrl(u) {
    let s = String(u || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) {
      if (/^[\w.-]+\.[a-z]{2,}/i.test(s)) s = 'https://' + s; else return '';
    }
    try {
      const url = new URL(s);
      return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch (e) { return ''; }
  }
  function normalizeUrlInput(u) {
    let s = String(u || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    return s;
  }
  function shortYtUrl(u) {
    const s = String(u || '').trim();
    if (!s) return '';
    return s.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');
  }

  function hexToRgbaSafe(c, a) { return hexToRgba(c, a); }

  /* ===================================================================
     3. 상태 · 설정 · UI 상태
     =================================================================== */
  const state = {};
  TABLES.forEach(t => { state[t] = []; });

  const DEFAULT_SETTINGS = {
    currentMemberId: null,
    onboarded: false,
    pinEnabled: false,
    pinHash: '',
    pinSalt: '',
    lastTab: 'chat',
    ytBasis: 'auto',
    ttsOn: true,
    /* 알림 설정 (⚙️ 설정 → 🔔 알림 설정) */
    notifySound: true,                 // 알림음 켜기/끄기 (기본 ON)
    notifyChat: true,                  // 알림 대상: 채팅·공지(📌) (기본 ON)
    notifyChore: true,                 // 알림 대상: 나에게 온 할 일 (기본 ON)
    notifyPoll: true,                  // 알림 대상: 새 식당 투표 (기본 ON)
    notifySoundChoice: 'lucky-annyeong', // 알림음 선택: lucky-annyeong | lucky-annyeonghaseyo | chime
    emojiRecent: []                    // 이모지 피커 '자주' 탭 (최근에 고른 이모지)
  };
  let settings = loadSettings();
  let mode = 'local';            // 'local' | 'cloud'
  let adapter = null;
  let connectionStatus = '';     // Supabase realtime 상태

  const ui = {
    tab: 'chat',
    settingsOpen: false,
    calMonth: null,
    selectedDate: null,
    choreDate: null,
    studyDay: null,
    studyFilter: 'all',
    ytFilter: 'all',
    rouletteActive: false,
    roulette: {},
    speaking: false,
    aiServerMode: 'unknown',     // 'unknown' | 'gemini' | 'demo'
    bootWarning: '',
    /* 채팅 미디어 · 이모지 피커 */
    emojiOpen: false,
    emojiTab: 'recent',
    attachOpen: false,
    composerAttachment: null,    // 보낼 준비가 된 첨부 { kind, blob, name, size, contentType, previewUrl }
    composerPreparing: '',       // 사진 압축 중 안내 문구
    pendingUpload: null,         // 업로드 중 임시 말풍선
    uploadingMedia: false,
    lightbox: null
  };

  let aiMessages = loadAiChat();
  let aiBusy = false;
  let aiTtsOn = settings.ttsOn !== false;
  let aiUsage = null;          // 오늘 AI 사용량 { used, limit, remaining, quotaDate, resetHourKst }
  let aiUsageLoading = false;
  let speechSupported = false;
  let listening = false;
  let recognition = null;
  let currentUtterance = null;
  let speechTextBuffer = '';
  let lastHeardText = '';
  let forceChatScroll = false;

  const dom = {};

  function loadSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(STORAGE_SETTINGS_KEY) || '{}') || {}; } catch (e) { s = {}; }
    return Object.assign({}, DEFAULT_SETTINGS, s);
  }
  function saveSettings() {
    try { localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }
  function loadAiChat() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_AI_CHAT_KEY) || '[]');
      return Array.isArray(arr) ? arr.slice(-30) : [];
    } catch (e) { return []; }
  }
  function saveAiChat() {
    try { localStorage.setItem(STORAGE_AI_CHAT_KEY, JSON.stringify(aiMessages.slice(-30))); } catch (e) { /* ignore */ }
  }

  /* ===================================================================
     4. 예시 데이터 (5인 가족)
     =================================================================== */
  function buildSampleData() {
    const t = todayStr();
    const now = nowMs();
    const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
    const ids = {};
    const family_members = DEFAULT_MEMBERS.map((m, i) => {
      const id = uid();
      ids[m.name] = id;
      return { id: id, name: m.name, emoji: m.emoji, color: m.color, created_at: iso(900 - i) };
    });

    const messages = [
      { id: uid(), author_id: ids['엄마'], text: '우리 가족 허브에 오신 걸 환영해요! 여기서 일정, 식당 투표, 할 일, 게임 아이디어, 유튜브, 학습을 같이 챙겨요 🏡', pinned: true, created_at: iso(310) },
      { id: uid(), author_id: ids['아빠'], text: '이번 주말에 온 가족 대청소 한번 하자 💪', pinned: false, created_at: iso(260) },
      { id: uid(), author_id: ids['첫째'], text: '게임 보드에 「뱀 게임」 아이디어 올려 뒀어요! 🐍', pinned: false, created_at: iso(190) },
      { id: uid(), author_id: ids['둘째'], text: '유튜브에 새 영상 올렸어요! 구독자 수 확인해 주세요 🎬', pinned: false, created_at: iso(120) },
      { id: uid(), author_id: ids['셋째'], text: '할머니 댁 가면 같이 게임 할래요!! 🐥', pinned: false, created_at: iso(45) }
    ];

    const events = [
      { id: uid(), title: '가족 회의 (이번 주 계획 짜기)', date: t, time: '20:00', memo: '저녁 먹고 10분만 모여요!', author_id: ids['엄마'], created_at: iso(800) },
      { id: uid(), title: '셋째 유치원 발표회', date: addDaysStr(t, 1), time: '10:30', memo: '가족 모두 오기 🎶', author_id: ids['엄마'], created_at: iso(790) },
      { id: uid(), title: '온 가족 영화의 밤 🍿', date: addDaysStr(t, 3), time: '19:00', memo: '볼 영화는 그날 저녁에 투표로 정해요', author_id: ids['아빠'], created_at: iso(780) },
      { id: uid(), title: '할머니 댁 방문', date: addDaysStr(t, 5), time: '11:00', memo: '점심 같이 먹고 와요 🚗', author_id: ids['아빠'], created_at: iso(770) }
    ];

    const pollOpenId = uid();
    const optA = uid(), optB = uid(), optC = uid();
    const pollClosedId = uid();
    const optD = uid(), optE = uid();
    const restaurant_polls = [
      { id: pollOpenId, title: '오늘 저녁 메뉴 뭐 먹지?', status: 'open', winner_option_id: null, closed_at: null, created_at: iso(90) },
      { id: pollClosedId, title: '지난 주말 저녁 메뉴', status: 'closed', winner_option_id: optD, closed_at: iso(60 * 26), created_at: iso(60 * 50) }
    ];
    const poll_options = [
      { id: optA, poll_id: pollOpenId, name: '엄마표 카레', menu: '카레라이스 + 샐러드', memo: '집에 있는 재료로 만들 수 있어요', link: '', created_at: iso(88) },
      { id: optB, poll_id: pollOpenId, name: '동네 김밥집', menu: '참치김밥 + 라면', memo: '빨리 먹기 좋아요', link: 'https://www.google.com/maps/search/?api=1&query=김밥천국', created_at: iso(86) },
      { id: optC, poll_id: pollOpenId, name: '피자', menu: '페퍼로니 피자', memo: '셋째가 제일 좋아해요 🍕', link: '', created_at: iso(84) },
      { id: optD, poll_id: pollClosedId, name: '치킨', menu: '후라이드 반 + 양념 반', memo: '주말엔 역시 치킨!', link: '', created_at: iso(60 * 48) },
      { id: optE, poll_id: pollClosedId, name: '떡볶이', menu: '매운 떡볶이 + 튀김', memo: '둘째·셋째 픽!', link: '', created_at: iso(60 * 47) }
    ];
    const poll_votes = [
      { id: uid(), poll_id: pollOpenId, option_id: optA, voter_id: ids['엄마'], created_at: iso(70) },
      { id: uid(), poll_id: pollOpenId, option_id: optB, voter_id: ids['아빠'], created_at: iso(65) },
      { id: uid(), poll_id: pollOpenId, option_id: optC, voter_id: ids['첫째'], created_at: iso(55) },
      { id: uid(), poll_id: pollOpenId, option_id: optC, voter_id: ids['둘째'], created_at: iso(50) },
      { id: uid(), poll_id: pollClosedId, option_id: optD, voter_id: ids['엄마'], created_at: iso(60 * 30) },
      { id: uid(), poll_id: pollClosedId, option_id: optD, voter_id: ids['아빠'], created_at: iso(60 * 29) },
      { id: uid(), poll_id: pollClosedId, option_id: optD, voter_id: ids['첫째'], created_at: iso(60 * 28) },
      { id: uid(), poll_id: pollClosedId, option_id: optE, voter_id: ids['둘째'], created_at: iso(60 * 27) },
      { id: uid(), poll_id: pollClosedId, option_id: optE, voter_id: ids['셋째'], created_at: iso(60 * 27) }
    ];

    const chores = [
      { id: uid(), title: '설거지 하기', assignee_id: ids['아빠'], done: false, due_date: t, created_at: iso(300) },
      { id: uid(), title: '현관 신발 정리하기', assignee_id: ids['첫째'], done: false, due_date: t, created_at: iso(295) },
      { id: uid(), title: '내일 물통·알림장 챙기기', assignee_id: ids['둘째'], done: false, due_date: t, created_at: iso(290) },
      { id: uid(), title: '분리수거 내놓기', assignee_id: ids['엄마'], done: true, due_date: t, created_at: iso(285) }
    ];

    const game_tasks = [
      { id: uid(), title: '빌런퇴치: 참아라, 냥발!', memo: '출시 완료! AI 에이전트로 만든 게임 🐱', assignee_id: ids['엄마'], status: 'done', created_at: iso(900), updated_at: iso(900) },
      { id: uid(), title: '완성 게임 #2', memo: '완성했어요! 제목을 자유롭게 바꿔 보세요 ✏️', assignee_id: ids['엄마'], status: 'done', created_at: iso(890), updated_at: iso(890) },
      { id: uid(), title: '완성 게임 #3', memo: '완성했어요! 제목을 자유롭게 바꿔 보세요 ✏️', assignee_id: ids['엄마'], status: 'done', created_at: iso(880), updated_at: iso(880) },
      { id: uid(), title: '구름위 원정대', memo: '만드는 중! ☁️ 하늘을 나는 모험 게임', assignee_id: ids['엄마'], status: 'making', created_at: iso(870), updated_at: iso(400) },
      { id: uid(), title: '요트로 세계여행', memo: '만드는 중! ⛵ 세계를 돌아다니는 요트 게임', assignee_id: ids['엄마'], status: 'making', created_at: iso(860), updated_at: iso(390) },
      { id: uid(), title: '뱀 게임 만들기', memo: '사과를 먹으면 길어져요 🐍', assignee_id: ids['첫째'], status: 'idea', created_at: iso(200), updated_at: iso(200) },
      { id: uid(), title: '가족 퀴즈 앱', memo: '가족 생일·좋아하는 음식 맞히기 퀴즈!', assignee_id: ids['둘째'], status: 'idea', created_at: iso(180), updated_at: iso(180) },
      { id: uid(), title: '점프 게임', memo: '장애물을 점프로 피해요! 스페이스바로 점프', assignee_id: ids['셋째'], status: 'idea', created_at: iso(160), updated_at: iso(160) },
      { id: uid(), title: '가위바위보 대결', memo: '이모지로 가위바위보! 비기면 다시!', assignee_id: ids['아빠'], status: 'test', created_at: iso(150), updated_at: iso(140) }
    ];

    const youtube_channels = [
      { id: uid(), name: '엄마의 살림레시피', owner_id: ids['엄마'], channel_url: 'https://www.youtube.com/@home_recipe', channel_id: '', subscribers: 680, watch_hours: 1650, shorts_views: 420000, uploads_90d: 4, memo: '주 2회 요리·살림 영상 · 다음 목표: 구독자 1,000명!', last_updated: t, created_at: iso(800) },
      { id: uid(), name: '아빠의 공구 리뷰', owner_id: ids['아빠'], channel_url: '@dad_tools', channel_id: '', subscribers: 1240, watch_hours: 4380, shorts_views: 2100000, uploads_90d: 3, memo: '공구 리뷰 장기 채널 · 2단계 달성 유지하기!', last_updated: t, created_at: iso(790) },
      { id: uid(), name: '주말 낚시 일기', owner_id: ids['아빠'], channel_url: 'https://www.youtube.com/@weekend_fishing', channel_id: '', subscribers: 410, watch_hours: 890, shorts_views: 3300000, uploads_90d: 5, memo: '쇼츠로 쑥쑥! 1단계까지 구독자 90명 남았어요', last_updated: t, created_at: iso(780) },
      { id: uid(), name: '첫째의 게임 실험실', owner_id: ids['첫째'], channel_url: '@game_lab_first', channel_id: '', subscribers: 320, watch_hours: 210, shorts_views: 780000, uploads_90d: 6, memo: '마인크래프트·로블록스 게임 실험 영상 · 쇼츠 위주로 올리기', last_updated: t, created_at: iso(770) },
      { id: uid(), name: '둘째의 댄스 다이어리', owner_id: ids['둘째'], channel_url: '@dance_diary_second', channel_id: '', subscribers: 180, watch_hours: 60, shorts_views: 150000, uploads_90d: 2, memo: '춤 추는 영상 · 주 1회 올리기 도전!', last_updated: t, created_at: iso(760) },
      { id: uid(), name: '셋째의 장난감 놀이', owner_id: ids['셋째'], channel_url: '@toy_play_third', channel_id: '', subscribers: 45, watch_hours: 12, shorts_views: 9500, uploads_90d: 1, memo: '좋아하는 장난감 놀이 영상 · 엄마랑 같이 올려요', last_updated: t, created_at: iso(750) }
    ];

    const academy_schedules = [
      { id: uid(), child_id: ids['첫째'], title: '수학 학원', days: ['mon', 'wed', 'fri'], time: '16:00', memo: '학원 버스 16:50 · 끝나면 아빠 픽업', created_at: iso(700) },
      { id: uid(), child_id: ids['첫째'], title: '영어 학원', days: ['tue', 'thu'], time: '17:00', memo: '단어 20개 숙제 · 엄마 픽업', created_at: iso(690) },
      { id: uid(), child_id: ids['둘째'], title: '태권도', days: ['mon', 'wed', 'fri'], time: '17:30', memo: '도복 챙기기 · 걸어서 하원', created_at: iso(680) },
      { id: uid(), child_id: ids['둘째'], title: '피아노', days: ['tue'], time: '16:00', memo: '교재 챙기기 · 16:50 픽업', created_at: iso(670) },
      { id: uid(), child_id: ids['셋째'], title: '방과후 체육', days: ['sat'], time: '10:00', memo: '운동화 챙기기 · 엄마 픽업', created_at: iso(660) }
    ];

    const phone_classes = [
      { id: uid(), child_id: ids['첫째'], kind: 'english', title: '', days: ['mon', 'wed', 'fri'], time: '17:00', memo: '단어 10개 복습하기', done_date: null, created_at: iso(650) },
      { id: uid(), child_id: ids['첫째'], kind: 'korean', title: '', days: ['tue', 'thu'], time: '18:00', memo: '숙제: 워크북 p.12~13', done_date: null, created_at: iso(640) },
      { id: uid(), child_id: ids['둘째'], kind: 'english', title: '', days: ['tue', 'thu'], time: '16:30', memo: '좋아하는 문장 3개 말하기', done_date: null, created_at: iso(630) },
      { id: uid(), child_id: ids['셋째'], kind: 'english', title: '첫걸음 전화영어', days: ['mon', 'wed', 'fri'], time: '16:00', memo: '알파벳 송 따라 부르기', done_date: null, created_at: iso(620) }
    ];

    const math_progress = [
      { id: uid(), child_id: ids['첫째'], book: '중1 수학 (1학기)', units: [
        { id: uid(), title: '자연수의 성질', done: true },
        { id: uid(), title: '정수와 유리수', done: true },
        { id: uid(), title: '유리수의 계산', done: true },
        { id: uid(), title: '일차방정식', done: false },
        { id: uid(), title: '좌표평면과 그래프', done: false }
      ], created_at: iso(600) },
      { id: uid(), child_id: ids['둘째'], book: '초등 수학 5-2', units: [
        { id: uid(), title: '분수의 곱셈', done: true },
        { id: uid(), title: '분수의 나눗셈', done: false },
        { id: uid(), title: '소수의 곱셈', done: false },
        { id: uid(), title: '다각형의 넓이', done: false }
      ], created_at: iso(590) },
      { id: uid(), child_id: ids['셋째'], book: '초등 수학 2-1', units: [
        { id: uid(), title: '세 자리 수', done: true },
        { id: uid(), title: '곱셈', done: true },
        { id: uid(), title: '길이 재기', done: false },
        { id: uid(), title: '시간과 시각', done: false }
      ], created_at: iso(580) }
    ];

    return {
      seeded: true,
      family_members: family_members,
      messages: messages,
      events: events,
      restaurant_polls: restaurant_polls,
      poll_options: poll_options,
      poll_votes: poll_votes,
      chores: chores,
      game_tasks: game_tasks,
      youtube_channels: youtube_channels,
      academy_schedules: academy_schedules,
      phone_classes: phone_classes,
      math_progress: math_progress
    };
  }

  /* ===================================================================
     5. 저장 어댑터 (로컬 / Supabase)
     =================================================================== */
  function snapshotData() {
    const o = { seeded: true };
    TABLES.forEach(t => { o[t] = state[t]; });
    return o;
  }

  function createLocalAdapter() {
    function save() {
      try { localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(snapshotData())); }
      catch (e) { console.error('localStorage save failed', e); toast('브라우저 저장 공간이 부족해 저장하지 못했어요.', 'error'); }
    }
    function normalizeRow(table, row) {
      const r = Object.assign({}, row);
      if (!r.id) r.id = uid();
      if (!r.created_at) r.created_at = nowISO();
      return r;
    }
    return {
      mode: 'local',
      async init(onExternalChange) {
        let stored = null;
        try { stored = JSON.parse(localStorage.getItem(STORAGE_DATA_KEY) || 'null'); } catch (e) { stored = null; }
        if (stored && stored.seeded) {
          TABLES.forEach(t => { state[t] = Array.isArray(stored[t]) ? stored[t] : []; });
        } else {
          const d = buildSampleData();
          TABLES.forEach(t => { state[t] = d[t]; });
          save();
        }
        window.addEventListener('storage', (e) => {
          if (e.key === STORAGE_DATA_KEY && e.newValue) {
            try {
              const d = JSON.parse(e.newValue);
              const prev = {};
              TABLES.forEach(t => { prev[t] = state[t]; state[t] = Array.isArray(d[t]) ? d[t] : []; });
              notifyLocalDiff(prev);   // 다른 탭에서 새 글·할 일·투표가 들어오면 알림
              onExternalChange();
            } catch (err) { /* ignore */ }
          }
        });
      },
      async insert(table, row) {
        const r = normalizeRow(table, row);
        state[table].push(r);
        save();
        return r;
      },
      async insertMany(table, rows) {
        const list = (rows || []).map(row => normalizeRow(table, row));
        list.forEach(r => state[table].push(r));
        save();
        return list;
      },
      async update(table, id, patch) {
        const r = state[table].find(x => x.id === id);
        if (r) { Object.assign(r, patch); save(); }
        return r;
      },
      async remove(table, id) {
        state[table] = state[table].filter(x => x.id !== id);
        save();
      },
      async deleteWhere(table, match) {
        state[table] = state[table].filter(x => !matches(x, match));
        save();
      },
      async updateWhere(table, match, patch) {
        state[table].forEach(x => { if (matches(x, match)) Object.assign(x, patch); });
        save();
      },
      async replaceAllWithSample() {
        const d = buildSampleData();
        TABLES.forEach(t => { state[t] = d[t]; });
        save();
      },
      async clearContent() {
        CONTENT_TABLES.forEach(t => { state[t] = []; });
        save();
      },
      /* 로컬 체험 모드: 파일을 data URL로 읽어 그대로 저장해요 (미리보기·다운로드 동일 동작) */
      async uploadMedia(path, blob) {
        const url = await new Promise((resolve, reject) => {
          try {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result || ''));
            fr.onerror = () => reject(new Error('파일을 읽지 못했어요.'));
            fr.readAsDataURL(blob);
          } catch (e) { reject(new Error('파일을 읽지 못했어요.')); }
        });
        return { url: url, path: '' };
      },
      async removeMedia() { /* 로컬 모드: data URL은 메시지 행과 함께 사라져요 */ }
    };
  }

  function createSupabaseAdapter() {
    let sb = null;
    let channel = null;
    let channelStatus = '';
    let onExternal = null;

    function toErr(error) {
      const msg = error && (error.message || error.details || error.hint) ? (error.message || error.details || error.hint) : '알 수 없는 오류';
      return new Error(String(msg));
    }
    function upsertLocal(table, row) {
      if (!row || !row.id) return;
      const arr = state[table];
      const idx = arr.findIndex(x => x.id === row.id);
      if (idx >= 0) arr[idx] = row; else arr.push(row);
    }
    function loadScript() {
      return new Promise((resolve, reject) => {
        if (window.supabase && typeof window.supabase.createClient === 'function') { resolve(); return; }
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Supabase 스크립트를 불러오지 못했어요.'));
        document.head.appendChild(s);
      });
    }
    function sortById(rows) { return rows.slice().sort((a, b) => String(a.id).localeCompare(String(b.id))); }

    async function refreshAll() {
      let changed = false;
      for (const t of TABLES) {
        const res = await sb.from(t).select('*').eq('family_code', FAMILY_CODE);
        if (res.error) throw toErr(res.error);
        const rows = sortById(Array.isArray(res.data) ? res.data : []);
        if (JSON.stringify(rows) !== JSON.stringify(sortById(state[t]))) {
          state[t] = rows;
          changed = true;
        }
      }
      return changed;
    }

    function applyRealtimePayload(t, payload) {
      try {
        if (payload.eventType === 'DELETE') {
          const id = payload.old && payload.old.id;
          state[t] = state[t].filter(x => x.id !== id);
        } else if (payload.new) {
          const prevRow = state[t].find(x => x.id === payload.new.id) || null;
          const isOwn = consumeOwnEcho(t, payload.new.id);
          upsertLocal(t, payload.new);
          if (!isOwn) handleRealtimeNotify(t, payload.eventType, payload.new, prevRow);
        }
        if (onExternal) onExternal();
      } catch (err) { console.error('realtime apply error', err); }
    }

    function subscribeChannel() {
      try { if (channel) { sb.removeChannel(channel).catch(() => {}); } } catch (e) { /* ignore */ }
      channel = sb.channel('family-hub-' + FAMILY_CODE + '-' + Date.now());
      TABLES.forEach(t => {
        channel.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: 'family_code=eq.' + FAMILY_CODE }, (payload) => applyRealtimePayload(t, payload));
      });
      channelStatus = 'connecting';
      channel.subscribe((status) => {
        channelStatus = status;
        if (status === 'SUBSCRIBED') connectionStatus = 'online';
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') connectionStatus = 'error';   // 안드로이드 Chrome은 백그라운드에서 WebSocket을 끊어요 → 화면에 돌아오면 resync()가 다시 붙여요
        else connectionStatus = 'connecting';
        scheduleRender();
      });
    }

    return {
      mode: 'cloud',
      async init(onExternalChange) {
        onExternal = onExternalChange;
        await loadScript();
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        await refreshAll();

        // 완전히 빈 Supabase 프로젝트라면 기본 5인 가족 이름만 넣어 시작해요 (내용은 깨끗하게 비어 있음)
        if (state.family_members.length === 0) {
          for (const m of DEFAULT_MEMBERS) {
            const row = { id: uid(), family_code: FAMILY_CODE, name: m.name, emoji: m.emoji, color: m.color, created_at: nowISO() };
            const res = await sb.from('family_members').insert(row).select().single();
            if (res.error) throw toErr(res.error);
            state.family_members.push(res.data);
          }
        }

        // 실시간 구독 (Realtime)
        subscribeChannel();

        // 안전망: 화면이 보일 때 30초마다 조용히 다시 확인 (혹시 실시간이 끊겨도 맞춰지도록)
        setInterval(() => {
          if (document.visibilityState !== 'visible') return;
          refreshAll().then(changed => { if (changed) onExternalChange(); }).catch(() => {});
        }, 30000);
      },
      async insert(table, row) {
        const payload = Object.assign({ id: uid(), family_code: FAMILY_CODE, created_at: nowISO() }, row);
        // ★ 응답·Realtime 브로드캐스트보다 먼저 ‘내 글’ 표시를 해 둬야
        //   WebSocket이 HTTP 응답보다 먼저 도착해도 내 글에 알림이 울리지 않아요.
        markOwnEcho(table, payload.id);
        let res;
        try {
          res = await sb.from(table).insert(payload).select().single();
        } catch (err) {
          ownEcho.delete(table + ':' + payload.id);
          throw err;
        }
        if (res.error) { ownEcho.delete(table + ':' + payload.id); throw toErr(res.error); }
        upsertLocal(table, res.data);
        return res.data;
      },
      /* 여러 날 일정처럼 같은 내용의 행을 한 번에 넣을 때 (Supabase 배열 insert 1회) */
      async insertMany(table, rows) {
        const payloads = (rows || []).map(row => Object.assign({ id: uid(), family_code: FAMILY_CODE, created_at: nowISO() }, row));
        if (!payloads.length) return [];
        // ★ 실시간 메아리가 HTTP 응답보다 먼저 와도 내 글로 표시되도록 미리 표시
        payloads.forEach(p => markOwnEcho(table, p.id));
        let res;
        try {
          res = await sb.from(table).insert(payloads).select();
        } catch (err) {
          payloads.forEach(p => ownEcho.delete(table + ':' + p.id));
          throw err;
        }
        if (res.error) { payloads.forEach(p => ownEcho.delete(table + ':' + p.id)); throw toErr(res.error); }
        const out = Array.isArray(res.data) ? res.data : [];
        out.forEach(r => upsertLocal(table, r));
        return out;
      },
      async update(table, id, patch) {
        markOwnEcho(table, id);            // ★ update도 실시간 메아리(공지 고정 등)가 응답보다 먼저 올 수 있어 먼저 표시
        let res;
        try {
          res = await sb.from(table).update(patch).eq('id', id).eq('family_code', FAMILY_CODE).select().single();
        } catch (err) {
          ownEcho.delete(table + ':' + id);
          throw err;
        }
        if (res.error) { ownEcho.delete(table + ':' + id); throw toErr(res.error); }
        upsertLocal(table, res.data);
        return res.data;
      },
      async resync() {
        // 화면이 다시 보일 때: 안드로이드 Chrome이 백그라운드에서 끊은 실시간 연결을 다시 붙이고 최신 데이터를 맞춰요
        try {
          const changed = await refreshAll();
          if (changed && onExternal) onExternal();
        } catch (e) { /* ignore */ }
        if (!channel || channelStatus === 'CLOSED' || channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
          try { subscribeChannel(); } catch (e) { /* ignore */ }
        }
      },
      async remove(table, id) {
        const res = await sb.from(table).delete().eq('id', id).eq('family_code', FAMILY_CODE);
        if (res.error) throw toErr(res.error);
        state[table] = state[table].filter(x => x.id !== id);
      },
      async deleteWhere(table, match) {
        let q = sb.from(table).delete().eq('family_code', FAMILY_CODE);
        Object.keys(match).forEach(k => { q = q.eq(k, match[k]); });
        const res = await q;
        if (res.error) throw toErr(res.error);
        state[table] = state[table].filter(x => !matches(x, match));
      },
      async updateWhere(table, match, patch) {
        let q = sb.from(table).update(patch).eq('family_code', FAMILY_CODE);
        Object.keys(match).forEach(k => { q = q.eq(k, match[k]); });
        const res = await q;
        if (res.error) throw toErr(res.error);
        state[table].forEach(x => { if (matches(x, match)) Object.assign(x, patch); });
      },
      async replaceAllWithSample() {
        const sample = buildSampleData();
        const delOrder = ['poll_votes', 'poll_options', 'restaurant_polls', 'messages', 'events', 'chores', 'game_tasks', 'youtube_channels', 'academy_schedules', 'phone_classes', 'math_progress', 'family_members'];
        for (const t of delOrder) {
          const res = await sb.from(t).delete().eq('family_code', FAMILY_CODE);
          if (res.error) throw toErr(res.error);
        }
        const insertOrder = ['family_members', 'messages', 'events', 'restaurant_polls', 'poll_options', 'poll_votes', 'chores', 'game_tasks', 'youtube_channels', 'academy_schedules', 'phone_classes', 'math_progress'];
        for (const t of insertOrder) {
          const rows = (sample[t] || []).map(r => Object.assign({ family_code: FAMILY_CODE }, r));
          if (!rows.length) continue;
          const res = await sb.from(t).insert(rows);
          if (res.error) throw toErr(res.error);
        }
        TABLES.forEach(t => { state[t] = sample[t]; });
      },
      async clearContent() {
        for (const t of CONTENT_TABLES) {
          const res = await sb.from(t).delete().eq('family_code', FAMILY_CODE);
          if (res.error) throw toErr(res.error);
          state[t] = [];
        }
        // 채팅 첨부(사진·파일)도 같이 정리 (실패해도 내용 비우기는 그대로 진행)
        try {
          const listed = await sb.storage.from(CHAT_MEDIA_BUCKET).list(FAMILY_CODE, { limit: 1000 });
          const items = (listed && !listed.error && Array.isArray(listed.data)) ? listed.data.filter(o => o && o.name) : [];
          if (items.length) await sb.storage.from(CHAT_MEDIA_BUCKET).remove(items.map(o => FAMILY_CODE + '/' + o.name));
        } catch (e) { /* ignore */ }
      },
      /* Supabase Storage 버킷 chat-media 에 업로드 → 공개 URL 반환 */
      async uploadMedia(path, blob, contentType) {
        const res = await sb.storage.from(CHAT_MEDIA_BUCKET).upload(path, blob, {
          contentType: contentType || 'application/octet-stream',
          upsert: false,
          cacheControl: '3600'
        });
        if (res.error) throw toErr(res.error);
        const pub = sb.storage.from(CHAT_MEDIA_BUCKET).getPublicUrl(path);
        const url = (pub && pub.data && pub.data.publicUrl) ? pub.data.publicUrl : '';
        if (!url) throw new Error('업로드한 파일 주소를 만들지 못했어요.');
        return { url: url, path: path };
      },
      async removeMedia(path) {
        if (!path) return;
        try { await sb.storage.from(CHAT_MEDIA_BUCKET).remove([path]); } catch (e) { /* 첨부 정리 실패는 무시 */ }
      }
    };
  }

  async function initAdapter() {
    const cloudConfigured = /^https:\/\/[a-z0-9.-]+\.supabase\.co$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 30;
    if (cloudConfigured) {
      try {
        const a = createSupabaseAdapter();
        await a.init(handleExternalChange);
        adapter = a;
        mode = 'cloud';
        return;
      } catch (err) {
        console.error('Supabase init failed:', err);
        ui.bootWarning = '⚠️ Supabase에 연결하지 못해 로컬 체험 모드로 열었어요. config.js의 주소·키를 확인해 주세요.';
      }
    }
    adapter = createLocalAdapter();
    mode = 'local';
    await adapter.init(handleExternalChange);
  }

  async function ensureMembersExist() {
    if (state.family_members.length > 0) return;
    for (const m of DEFAULT_MEMBERS) {
      await adapter.insert('family_members', { name: m.name, emoji: m.emoji, color: m.color });
    }
  }

  function handleExternalChange() { scheduleRender(); }

  /* ===================================================================
     6. 계산 도우미 (멤버 · 투표 · 유튜브 · 학습 · AI 컨텍스트)
     =================================================================== */
  function memberOf(id) {
    return state.family_members.find(m => m.id === id) || GHOST_MEMBER;
  }
  function getCurrentMember() {
    return state.family_members.find(m => m.id === settings.currentMemberId) || null;
  }
  function setCurrentMember(id) {
    if (!state.family_members.some(m => m.id === id)) return;
    settings.currentMemberId = id;
    settings.onboarded = true;
    saveSettings();
    updateChatPlaceholder();
    renderAll();
    const m = memberOf(id);
    try { NOTIFY.syncPushMember(id); } catch (e) { /* ignore */ }
    toast('지금 나는 ' + m.emoji + ' ' + m.name + '!', 'success');
  }
  function defaultChildId() {
    if (ui.studyFilter !== 'all' && state.family_members.some(m => m.id === ui.studyFilter)) return ui.studyFilter;
    const cur = getCurrentMember();
    const idx = state.family_members.findIndex(m => m.name === '첫째');
    if (idx >= 0) return state.family_members[idx].id;
    const nonParent = state.family_members.find(m => m.name !== '엄마' && m.name !== '아빠');
    return (nonParent || state.family_members[0] || {}).id || (cur ? cur.id : '');
  }
  function childChipHTML(m) {
    return '<span class="child-chip" style="background:' + hexToRgba(m.color, 0.15) + ';color:' + darken(m.color, 0.28) + '">' + esc(m.emoji) + ' ' + esc(m.name) + '</span>';
  }
  function memberChipOptionsHTML(name, selectedId, includeUnassigned, unassignedLabel) {
    let html = '';
    if (includeUnassigned) {
      html += '<label class="chip-option"><input type="radio" name="' + escAttr(name) + '" value=""' + (!selectedId ? ' checked' : '') + '><span class="chip-face" style="--mc:#9CA3AF">' + esc(unassignedLabel || '미정') + '</span></label>';
    }
    state.family_members.forEach(m => {
      html += '<label class="chip-option"><input type="radio" name="' + escAttr(name) + '" value="' + escAttr(m.id) + '"' + (m.id === selectedId ? ' checked' : '') + '><span class="chip-face" style="--mc:' + escAttr(m.color) + '"><span class="avatar xs" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' + esc(m.name) + '</span></label>';
    });
    return html;
  }

  /* ---------- 식당 투표 ---------- */
  function pollStats(pollId) {
    const opts = state.poll_options.filter(o => o.poll_id === pollId);
    const votes = state.poll_votes.filter(v => v.poll_id === pollId);
    const counts = {};
    opts.forEach(o => { counts[o.id] = 0; });
    votes.forEach(v => { if (counts[v.option_id] !== undefined) counts[v.option_id] += 1; });
    return { opts: opts, votes: votes, counts: counts, total: votes.length };
  }
  function pollWinnerInfo(pollId) {
    const st = pollStats(pollId);
    const max = st.opts.length ? Math.max.apply(null, st.opts.map(o => st.counts[o.id] || 0)) : 0;
    const winners = max > 0 ? st.opts.filter(o => st.counts[o.id] === max) : [];
    return { st: st, max: max, winners: winners };
  }

  /* ---------- 유튜브 수익화 계산 ---------- */
  const YT_STAGE1 = { subs: 500, uploads: 3, watch: 3000, shorts: 3000000 };
  const YT_STAGE2 = { subs: 1000, uploads: 0, watch: 4000, shorts: 10000000 };

  function ytBasisSetting() {
    const b = settings.ytBasis;
    return (b === 'watch' || b === 'shorts') ? b : 'auto';
  }
  function computeYtStage(ch, th) {
    const subs = Number(ch.subscribers) || 0;
    const watch = Number(ch.watch_hours) || 0;
    const shorts = Number(ch.shorts_views) || 0;
    const uploads = Number(ch.uploads_90d) || 0;
    const watchRatio = th.watch ? watch / th.watch : 0;
    const shortsRatio = th.shorts ? shorts / th.shorts : 0;
    const pref = ytBasisSetting();
    let basis;
    if (pref === 'watch') basis = 'watch';
    else if (pref === 'shorts') basis = 'shorts';
    else basis = shortsRatio > watchRatio ? 'shorts' : 'watch';

    const subsRatio = th.subs ? Math.min(subs / th.subs, 1) : 1;
    const viewRatioRaw = basis === 'shorts' ? shortsRatio : watchRatio;
    const viewRatio = Math.min(viewRatioRaw, 1);
    const uploadRatio = th.uploads ? Math.min(uploads / th.uploads, 1) : 1;
    const subsOk = subs >= th.subs;
    const uploadsOk = !th.uploads || uploads >= th.uploads;
    const viewsOk = basis === 'shorts' ? shorts >= th.shorts : watch >= th.watch;
    const achieved = subsOk && uploadsOk && viewsOk;
    const minRatio = Math.min(subsRatio, viewRatio, uploadRatio);
    let percent;
    if (achieved) percent = 100;
    else {
      const raw = minRatio * 100;
      percent = (raw > 0 && raw < 1) ? 1 : Math.round(raw);
    }
    const remSubs = Math.max(0, th.subs - subs);
    const remViews = Math.max(0, (basis === 'shorts' ? th.shorts : th.watch) - (basis === 'shorts' ? shorts : watch));
    const remUploads = th.uploads ? Math.max(0, th.uploads - uploads) : 0;
    return {
      achieved: achieved, percent: percent, basis: basis,
      subs: subs, subsThreshold: th.subs, subsOk: subsOk, remSubs: remSubs,
      uploads: uploads, uploadsThreshold: th.uploads || 0, uploadsOk: uploadsOk, remUploads: remUploads,
      viewValue: basis === 'shorts' ? shorts : watch,
      viewThreshold: basis === 'shorts' ? th.shorts : th.watch,
      viewsOk: viewsOk, remViews: remViews,
      watchRatio: watchRatio, shortsRatio: shortsRatio
    };
  }
  function computeYtProgress(ch) {
    const stage1 = computeYtStage(ch, YT_STAGE1);
    const stage2 = computeYtStage(ch, YT_STAGE2);
    let achievedStage = 0;
    if (stage2.achieved) achievedStage = 2;
    else if (stage1.achieved) achievedStage = 1;
    return { stage1: stage1, stage2: stage2, achievedStage: achievedStage };
  }
  function ytRemainingText(st, includeUploads) {
    if (st.achieved) return '없음 (모두 달성!)';
    const parts = [];
    if (st.remSubs > 0) parts.push('구독자 ' + fmtNum(st.remSubs) + '명');
    if (includeUploads && st.remUploads > 0) parts.push('업로드 ' + fmtNum(st.remUploads) + '개');
    if (st.remViews > 0) {
      if (st.basis === 'shorts') parts.push('쇼츠 조회수 ' + formatCount(st.remViews) + '회');
      else parts.push('시청시간 ' + fmtNum(st.remViews) + '시간');
    }
    return parts.join(' · ') || '거의 다 됐어요!';
  }
  function computeYtTotals() {
    const list = state.youtube_channels;
    let subs = 0, stage1Only = 0, stage2Done = 0;
    list.forEach(c => {
      subs += Number(c.subscribers) || 0;
      const p = computeYtProgress(c);
      if (p.achievedStage === 2) stage2Done += 1;
      else if (p.achievedStage === 1) stage1Only += 1;
    });
    return { channels: list.length, subscribers: subs, stage1Only: stage1Only, stage2Done: stage2Done, monetized: stage1Only + stage2Done };
  }
  function findClosestYtChannel() {
    const items = state.youtube_channels.map(c => ({ c: c, p: computeYtProgress(c) }));
    if (!items.length) return null;
    const notYet = items.filter(x => x.p.achievedStage === 0).sort((a, b) => b.p.stage1.percent - a.p.stage1.percent);
    if (notYet.length) return { item: notYet[0], target: 1 };
    const mid = items.filter(x => x.p.achievedStage === 1).sort((a, b) => b.p.stage2.percent - a.p.stage2.percent);
    if (mid.length) return { item: mid[0], target: 2 };
    return { item: items[0], target: 2, allDone: true };
  }
  function parseYoutubeIdentifier(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    let m = s.match(/\/channel\/(UC[\w-]{10,})/);
    if (m) return { type: 'id', value: m[1] };
    if (/^UC[\w-]{10,}$/.test(s)) return { type: 'id', value: s };
    m = s.match(/youtube\.com\/@([^\/?#\s]+)/);
    if (m) return { type: 'handle', value: '@' + m[1] };
    if (/^@[\w.\-]+$/.test(s)) return { type: 'handle', value: s };
    m = s.match(/youtube\.com\/(?:c|user)\/([^\/?#\s]+)/);
    if (m) return { type: 'username', value: m[1] };
    return null;
  }

  /* ---------- 유튜브 자동 불러오기 (/api/youtube · API 키 없이 무료) ----------
     · 구독자 수 · 총 동영상 수 · 최근 90일 업로드 수를 서버 함수에서 읽어 와요.
     · 총 동영상 수는 DB 컬럼이 없어서 이 기기의 localStorage에만 기억해요. (DB 오류 없음)
     · 시청시간·쇼츠 조회수는 절대 자동으로 덮어쓰지 않아요. */
  const YT_META_KEY = 'fh_yt_meta_v1';
  function loadYtMetaMap() {
    try { const m = JSON.parse(localStorage.getItem(YT_META_KEY) || '{}'); return (m && typeof m === 'object') ? m : {}; }
    catch (e) { return {}; }
  }
  function saveYtMetaMap(map) {
    try { localStorage.setItem(YT_META_KEY, JSON.stringify(map)); } catch (e) { /* 저장 공간이 없으면 그냥 넘어가요 */ }
  }
  function ytIdentifierKeys(channelId, channelUrl) {
    const keys = [];
    const id = String(channelId || '').trim();
    if (/^UC[\w-]{10,}$/.test(id)) keys.push('id:' + id);
    const ident = parseYoutubeIdentifier(channelUrl || '');
    if (ident) {
      if (ident.type === 'id') { const k = 'id:' + ident.value; if (keys.indexOf(k) < 0) keys.push(k); }
      else if (ident.type === 'handle') keys.push('handle:' + ident.value.toLowerCase());
      else keys.push(ident.type + ':' + ident.value.toLowerCase());
    }
    return keys;
  }
  function rememberYtMeta(channelId, channelUrl, data, fallbackTitle) {
    if (!data) return;
    const map = loadYtMetaMap();
    const keys = ytIdentifierKeys(channelId || data.channelId, channelUrl || data.url);
    if (data.channelId) { const k = 'id:' + data.channelId; if (keys.indexOf(k) < 0) keys.push(k); }
    if (data.handle) { const k = 'handle:' + String(data.handle).toLowerCase(); if (keys.indexOf(k) < 0) keys.push(k); }
    if (!keys.length) return;
    const incomingTotal = (data.totalVideos === undefined) ? null : data.totalVideos;
    const incomingUploads = (data.uploads90d === undefined) ? null : data.uploads90d;
    keys.forEach(k => {
      const prev = map[k] || {};
      map[k] = {
        title: data.title || prev.title || fallbackTitle || '',
        handle: data.handle || prev.handle || '',
        totalVideos: (incomingTotal != null) ? incomingTotal : (prev.totalVideos != null ? prev.totalVideos : null),
        uploads90d: (incomingUploads != null) ? incomingUploads : (prev.uploads90d != null ? prev.uploads90d : null),
        uploads90dCapped: (incomingUploads != null) ? !!data.uploads90dCapped : !!prev.uploads90dCapped,
        fetchedAt: data.fetchedAt || prev.fetchedAt || nowISO()
      };
    });
    saveYtMetaMap(map);
  }
  function ytMetaFor(c) {
    const map = loadYtMetaMap();
    const keys = ytIdentifierKeys(c && c.channel_id, c && c.channel_url);
    for (let i = 0; i < keys.length; i++) { if (map[keys[i]]) return map[keys[i]]; }
    return null;
  }
  function ytUploadsText(data) {
    if (!data || data.uploads90d == null) return '';
    const n = fmtNum(data.uploads90d);
    return data.uploads90dCapped
      ? ('최근 90일 업로드 ' + n + '개 이상(RSS 최대 15건)')
      : ('최근 90일 업로드 ' + n + '개');
  }
  async function fetchYoutubeInfo(rawUrl) {
    const target = String(rawUrl || '').trim();
    if (!target) return { ok: false, error: '유튜브 채널 주소나 @핸들을 먼저 입력해 주세요.' };
    let res, data = null;
    try {
      res = await fetch('./api/youtube?url=' + encodeURIComponent(target), { headers: { 'Accept': 'application/json' }, cache: 'no-store' });
      try { data = await res.json(); } catch (e) { data = null; }
    } catch (e) {
      return { ok: false, error: '인터넷 연결을 확인해 주세요.' };
    }
    if (!data || typeof data !== 'object') return { ok: false, error: '서버 응답을 읽지 못했어요. (HTTP ' + res.status + ')' };
    return data;
  }

  /* ---------- 학습 ---------- */
  function phoneKindOf(kind) { return PHONE_KIND_MAP[kind] || PHONE_KIND_MAP.other; }
  function mathStats(book) {
    const units = Array.isArray(book.units) ? book.units : [];
    const done = units.filter(u => u && u.done).length;
    const total = units.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const next = units.find(u => u && !u.done) || null;
    return { units: units, done: done, total: total, pct: pct, next: next };
  }
  function sortDays(days) {
    const arr = Array.isArray(days) ? days : [];
    return WEEK_ORDER.filter(k => arr.includes(k));
  }
  function dayOrderLabel(k) { return DAY_LABELS[k] || k; }

  /* ---------- AI 가족 데이터 컨텍스트 ---------- */
  function buildFamilyContext() {
    const t = todayStr();
    const todayDate = fromDateStr(t);
    const todayKey = todayDayKey();
    const memberName = (id) => { const m = memberOf(id); return m === GHOST_MEMBER ? '나간 멤버' : m.name; };

    const eventsUpcoming = state.events
      .filter(e => e.date >= t)
      .slice()
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || '').localeCompare(String(b.time || '')))
      .slice(0, 10)
      .map(e => ({ date: e.date, time: e.time || '', title: e.title, memo: e.memo || '', author: memberName(e.author_id) }));

    const choresToday = state.chores
      .filter(c => c.due_date === t)
      .map(c => ({ title: c.title, assignee: c.assignee_id ? memberName(c.assignee_id) : '미정', done: !!c.done }));

    const openPolls = state.restaurant_polls.filter(p => p.status !== 'closed').map(p => {
      const st = pollStats(p.id);
      const sorted = st.opts.slice().sort((a, b) => (st.counts[b.id] - st.counts[a.id]) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
      return {
        title: p.title,
        totalVotes: st.total,
        options: sorted.map(o => ({
          name: o.name, menu: o.menu || '', memo: o.memo || '',
          votes: st.counts[o.id] || 0,
          voters: st.votes.filter(v => v.option_id === o.id).map(v => memberName(v.voter_id))
        })),
        notVoted: state.family_members.filter(m => !st.votes.some(v => v.voter_id === m.id)).map(m => m.name)
      };
    });
    const closedPolls = state.restaurant_polls.filter(p => p.status === 'closed').slice(-3).map(p => {
      const w = pollWinnerInfo(p.id);
      return {
        title: p.title,
        totalVotes: w.st.total,
        winners: w.winners.map(o => ({ name: o.name, votes: w.max })),
        closedAt: p.closed_at || p.created_at || ''
      };
    });

    const gameCounts = { idea: 0, making: 0, test: 0, done: 0 };
    const gameTasks = state.game_tasks.map(g => {
      if (gameCounts[g.status] !== undefined) gameCounts[g.status] += 1;
      const st = STATUS_MAP[g.status];
      return { title: g.title, status: st ? st.label : g.status, assignee: g.assignee_id ? memberName(g.assignee_id) : '미정', memo: g.memo || '' };
    });

    const ytTotals = computeYtTotals();
    const ytChannels = state.youtube_channels.map(c => {
      const p = computeYtProgress(c);
      const owner = memberOf(c.owner_id);
      return {
        name: c.name,
        owner: owner === GHOST_MEMBER ? '담당자 없음' : owner.name,
        subscribers: Number(c.subscribers) || 0,
        watchHours1y: Number(c.watch_hours) || 0,
        shortsViews90d: Number(c.shorts_views) || 0,
        uploads90d: Number(c.uploads_90d) || 0,
        memo: c.memo || '',
        lastUpdated: c.last_updated || '',
        stage1: { achieved: p.stage1.achieved, percent: p.stage1.percent, basis: p.stage1.basis === 'shorts' ? '쇼츠' : '시청시간', remaining: ytRemainingText(p.stage1, true) },
        stage2: { achieved: p.stage2.achieved, percent: p.stage2.percent, basis: p.stage2.basis === 'shorts' ? '쇼츠' : '시청시간', remaining: ytRemainingText(p.stage2, false) }
      };
    });

    const academyAll = state.academy_schedules.map(a => ({
      child: memberName(a.child_id), title: a.title,
      days: sortDays(a.days).map(k => DAY_LABELS[k]).join(','),
      time: a.time || '', memo: a.memo || ''
    }));
    const academyToday = state.academy_schedules
      .filter(a => (a.days || []).includes(todayKey))
      .slice()
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
      .map(a => ({ child: memberName(a.child_id), title: a.title, time: a.time || '', memo: a.memo || '' }));

    const phoneClassesToday = state.phone_classes
      .filter(p => (p.days || []).includes(todayKey))
      .slice()
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
      .map(p => ({ child: memberName(p.child_id), kind: phoneKindOf(p.kind).label, label: p.title || '', time: p.time || '', memo: p.memo || '', doneToday: p.done_date === t }));

    const phoneAll = state.phone_classes.map(p => ({
      child: memberName(p.child_id), kind: phoneKindOf(p.kind).label,
      days: sortDays(p.days).map(k => DAY_LABELS[k]).join(','), time: p.time || '',
      memo: p.memo || '', doneToday: p.done_date === t
    }));

    const mathProgress = state.math_progress.map(b => {
      const st = mathStats(b);
      return {
        child: memberName(b.child_id), book: b.book,
        doneUnits: st.done, totalUnits: st.total, percent: st.pct,
        nextUnit: st.next ? st.next.title : null,
        units: st.units.map(u => ({ title: u.title, done: !!u.done }))
      };
    });

    return {
      today: t,
      weekday: WEEKDAYS[todayDate.getDay()] + '요일',
      familyMembers: state.family_members.map(m => ({ name: m.name, emoji: m.emoji })),
      events: { today: eventsUpcoming.filter(e => e.date === t), upcoming: eventsUpcoming },
      choresToday: choresToday,
      restaurantPolls: { open: openPolls, closed: closedPolls },
      gameBoard: { counts: gameCounts, tasks: gameTasks },
      youtube: { totals: ytTotals, channels: ytChannels },
      study: {
        todayWeekday: DAY_LABELS[todayKey],
        academyToday: academyToday,
        academies: academyAll,
        phoneClassesToday: phoneClassesToday,
        phoneClasses: phoneAll,
        mathProgress: mathProgress
      }
    };
  }

  /* ===================================================================
     7. 토스트 · 시트(모달) 시스템
     =================================================================== */
  function toast(message, type) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = message;
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstChild);
    const life = (type === 'long' || String(message).length > 42) ? 4600 : 2800;
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, life);
  }
  function handleAsyncError(err) {
    console.error(err);
    toast('처리하지 못했어요: ' + ((err && err.message) ? err.message : '알 수 없는 오류'), 'error');
  }

  let currentSheetOnDismiss = null;
  let lastFocusedBeforeSheet = null;

  function openSheet(opts) {
    const root = document.getElementById('overlay-root');
    if (!root) return null;
    root.innerHTML = '<div class="overlay-backdrop" data-overlay-close></div>' +
      '<div class="sheet ' + (opts.className || '') + '" role="dialog" aria-modal="true" aria-label="' + escAttr(opts.title || '메뉴') + '">' +
        '<div class="sheet-handle" aria-hidden="true"></div>' +
        '<header class="sheet-head">' +
          '<h2 class="sheet-title">' + (opts.titleHTML || esc(opts.title || '')) + '</h2>' +
          '<button type="button" class="icon-btn sheet-x" data-overlay-close aria-label="닫기">✕</button>' +
        '</header>' +
        '<div class="sheet-body">' + (opts.body || '') + '</div>' +
      '</div>';
    root.classList.add('open');
    lastFocusedBeforeSheet = document.activeElement;
    currentSheetOnDismiss = typeof opts.onDismiss === 'function' ? opts.onDismiss : null;
    $$('[data-overlay-close]', root).forEach(b => b.addEventListener('click', () => closeOverlay()));
    const sheet = $('.sheet', root);
    if (typeof opts.onMount === 'function') opts.onMount(sheet, root);
    setTimeout(() => {
      const focusEl = sheet.querySelector('input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), textarea, select');
      if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }, 70);
    return sheet;
  }

  function closeOverlay() {
    const root = document.getElementById('overlay-root');
    if (!root) return;
    const cb = currentSheetOnDismiss;
    currentSheetOnDismiss = null;
    root.classList.remove('open');
    root.innerHTML = '';
    if (cb) { try { cb(); } catch (e) { /* ignore */ } }
    if (lastFocusedBeforeSheet && document.body.contains(lastFocusedBeforeSheet)) {
      try { lastFocusedBeforeSheet.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocusedBeforeSheet = null;
  }

  function uiConfirm(opts) {
    return new Promise(resolve => {
      let settled = false;
      const finish = (val) => { if (settled) return; settled = true; resolve(val); };
      openSheet({
        title: opts.title || '확인',
        className: 'confirm-sheet',
        body: '<p class="confirm-msg">' + esc(opts.message || '') + '</p>' +
          '<div class="sheet-actions">' +
            '<button type="button" class="btn btn-ghost" data-cancel>' + esc(opts.cancelText || '취소') + '</button>' +
            '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + esc(opts.confirmText || '확인') + '</button>' +
          '</div>',
        onMount(sheet) {
          sheet.querySelector('[data-cancel]').addEventListener('click', () => { finish(false); closeOverlay(); });
          sheet.querySelector('[data-ok]').addEventListener('click', () => { finish(true); currentSheetOnDismiss = null; closeOverlay(); });
        },
        onDismiss() { finish(false); }
      });
    });
  }

  function uiActions(title, items) {
    openSheet({
      title: title,
      className: 'action-sheet',
      body: '<div class="action-list">' + items.map((it, i) =>
        '<button type="button" class="action-item' + (it.danger ? ' danger' : '') + '" data-idx="' + i + '">' +
          (it.emoji ? '<span class="action-emoji">' + it.emoji + '</span>' : '') +
          '<span>' + esc(it.label) + '</span>' +
        '</button>').join('') + '</div>',
      onMount(sheet) {
        $$('[data-idx]', sheet).forEach(btn => btn.addEventListener('click', () => {
          const it = items[parseInt(btn.dataset.idx, 10)];
          closeOverlay();
          if (it && typeof it.onSelect === 'function') {
            try {
              const r = it.onSelect();
              if (r && typeof r.catch === 'function') r.catch(handleAsyncError);
            } catch (err) { handleAsyncError(err); }
          }
        }));
      }
    });
  }

  function openFormModal(opts) {
    openSheet({
      title: opts.title,
      className: 'form-sheet ' + (opts.sheetClass || ''),
      body: '<form class="form" id="sheet-form" novalidate>' +
        opts.fieldsHTML +
        (opts.extraHTML || '') +
        '<div class="sheet-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="close-sheet">취소</button>' +
          '<button type="submit" class="btn btn-primary">' + esc(opts.submitLabel || '저장') + '</button>' +
        '</div>' +
      '</form>',
      onMount(sheet) {
        const form = sheet.querySelector('#sheet-form');
        if (typeof opts.onMount === 'function') opts.onMount(form, sheet);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const btn = form.querySelector('button[type="submit"]');
          if (btn) btn.disabled = true;
          Promise.resolve()
            .then(() => opts.onSubmit(new FormData(form), form))
            .then((ok) => { if (ok !== false) closeOverlay(); })
            .catch((err) => {
              console.error(err);
              toast('저장하지 못했어요: ' + ((err && err.message) ? err.message : '알 수 없는 오류'), 'error');
            })
            .then(() => { if (btn && document.body.contains(btn)) btn.disabled = false; });
        });
      }
    });
  }

  function emptyState(emoji, title, desc, btnHTML) {
    return '<div class="empty">' +
      '<div class="empty-emoji" aria-hidden="true">' + emoji + '</div>' +
      '<div class="empty-title">' + esc(title) + '</div>' +
      (desc ? '<div class="empty-desc">' + esc(desc) + '</div>' : '') +
      (btnHTML || '') +
    '</div>';
  }

  /* ===================================================================
     7-B. 알림 엔진 (NOTIFY) — 알림음 · 앱 내 배너 · 웹 푸시 기반
     -------------------------------------------------------------------
     · 소리 ①: 가족 목소리 MP3  ./sounds/lucky-annyeong.mp3 / lucky-annyeonghaseyo.mp3
     · 소리 ②: 합성 기본 차임 (Web Audio) — ‘기본 차임’ 선택 시 또는 파일이 없거나
               재생이 막혔을 때 대체
     · ⚙️ 설정: 알림음 켜기/끄기 · 알림음 선택 · 알림 대상(채팅·공지/할 일/투표) · 테스트
     · 앱 내 배너(#notify-root) + 서비스 워커(sw.js) 등록 + 웹 푸시 권한/구독 기반
     =================================================================== */
  const NOTIFY_SOUNDS = {
    'lucky-annyeong': { label: '럭키 안녕', file: 'lucky-annyeong.mp3', src: './sounds/lucky-annyeong.mp3' },
    'lucky-annyeonghaseyo': { label: '럭키 안녕하세요', file: 'lucky-annyeonghaseyo.mp3', src: './sounds/lucky-annyeonghaseyo.mp3' },
    'chime': { label: '기본 차임', file: '', src: '' }
  };
  const NOTIFY_DEFAULT_SOUND = 'lucky-annyeong';
  const NOTIFY_SW_URL = './sw.js';
  const NOTIFY_VAPID_KEY = String(CFG.VAPID_PUBLIC_KEY || '').trim();

  /* 내가 방금 넣은 항목이 실시간으로 ‘메아리’처럼 돌아올 때는 알림을 건너뛰려고 표시해 둬요 */
  const ownEcho = new Map();
  function markOwnEcho(table, id) {
    if (!id) return;
    if (table !== 'messages' && table !== 'chores' && table !== 'restaurant_polls') return;
    ownEcho.set(table + ':' + id, nowMs() + 12000);
  }
  function consumeOwnEcho(table, id) {
    const k = table + ':' + id;
    const exp = ownEcho.get(k);
    if (!exp) return false;
    ownEcho.delete(k);
    return exp > nowMs();
  }

  const NOTIFY = (function () {
    let audioCtx = null;
    let unlocked = false;
    let warmToken = 0;
    let swHooked = false;
    let pushReg = null;
    let pushSub = null;
    let permGranted = false;              // requestPermission()이 ‘granted’를 돌려준 경우 기억
    let swState = 'off';                  // 'off' | 'registering' | 'ready' | 'error'
    const audioEls = {};                  // key → HTMLAudioElement
    const soundAvail = { 'lucky-annyeong': 'unknown', 'lucky-annyeonghaseyo': 'unknown' };

    function refreshSettingsIfOpen() {
      if (!ui.settingsOpen) return;
      try { renderSettings(); } catch (e) { /* ignore */ }
    }

    function soundChoiceKey() {
      const c = settings.notifySoundChoice;
      return NOTIFY_SOUNDS[c] ? c : NOTIFY_DEFAULT_SOUND;
    }

    function pushOriginOK() {
      const h = location.hostname;
      return location.protocol === 'https:' || h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
    }

    /* ---------- 소리 ①: 가족 목소리 MP3 ---------- */
    function getAudioEl(key) {
      if (audioEls[key]) return audioEls[key];
      const info = NOTIFY_SOUNDS[key];
      if (!info || !info.src) return null;
      try {
        const el = new Audio(info.src);
        el.preload = 'auto';
        el.addEventListener('error', () => {
          if (soundAvail[key] !== 'missing') { soundAvail[key] = 'missing'; refreshSettingsIfOpen(); }
        });
        audioEls[key] = el;
        return el;
      } catch (e) { return null; }
    }

    function probeSounds() {
      if (typeof fetch !== 'function' || location.protocol === 'file:') return;
      Object.keys(NOTIFY_SOUNDS).forEach((key) => {
        const info = NOTIFY_SOUNDS[key];
        if (!info.src) return;
        try {
          fetch(info.src, { method: 'HEAD', cache: 'no-store' })
            .then((res) => {
              const ct = (res.headers.get('content-type') || '').toLowerCase();
              soundAvail[key] = (res.ok && ct.indexOf('text/html') < 0) ? 'ready' : 'missing';
              refreshSettingsIfOpen();
            })
            .catch(() => { soundAvail[key] = 'missing'; refreshSettingsIfOpen(); });
        } catch (e) { soundAvail[key] = 'missing'; }
      });
    }

    /* ---------- 소리 ②: 합성 기본 차임 (Web Audio) ---------- */
    function ensureCtx() {
      if (audioCtx) return audioCtx;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      } catch (e) { audioCtx = null; }
      return audioCtx;
    }

    function chimeNote(ctx, freq, t0, dur, vol) {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();
      const subGain = ctx.createGain();
      osc.type = 'sine';
      sub.type = 'triangle';
      /* 시작을 살짝 낮게 잡았다가 미끄러지듯 올라가며 ‘따~’ 하고 맑게 울려요 */
      osc.frequency.setValueAtTime(freq * 0.93, t0);
      osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.05);
      sub.frequency.setValueAtTime(freq * 0.93, t0);
      sub.frequency.exponentialRampToValueAtTime(freq, t0 + 0.05);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      subGain.gain.value = 0.32;
      osc.connect(gain);
      sub.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0); sub.start(t0);
      osc.stop(t0 + dur + 0.03); sub.stop(t0 + dur + 0.03);
    }

    function playSynth() {
      const ctx = ensureCtx();
      if (!ctx) return false;
      try {
        if (ctx.state === 'suspended') {
          const r = ctx.resume();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        }
        const t0 = ctx.currentTime + 0.02;
        chimeNote(ctx, 1318.51, t0, 0.12, 0.18);          /* 따 (미6) */
        chimeNote(ctx, 1567.98, t0 + 0.14, 0.30, 0.15);   /* 다~ (솔6) */
        return true;
      } catch (e) { return false; }
    }

    /* ---------- 재생 · 자동재생 잠금 해제 ---------- */
    function warmEl(key) {
      if (!key || key === 'chime') return;
      const info = NOTIFY_SOUNDS[key];
      if (!info || !info.src || soundAvail[key] === 'missing') return;
      const el = getAudioEl(key);
      if (!el) return;
      try {
        const prev = el.volume;
        el.volume = 0;
        const token = ++warmToken;
        const restore = () => {
          if (token !== warmToken) return;
          try { el.pause(); el.currentTime = 0; el.volume = prev; } catch (e) { /* ignore */ }
        };
        const p = el.play();
        if (p && typeof p.then === 'function') p.then(restore).catch(() => { try { el.volume = prev; } catch (e) { /* ignore */ } });
        else restore();
      } catch (e) { /* ignore */ }
    }

    function unlock() {
      /* 이미 한 번 잠금 해제했더라도, 안드로이드 Chrome이 백그라운드에서 돌아올 때
         오디오 컨텍스트가 suspended로 바뀌어 있을 수 있어 매번 resume()을 시도해요. */
      try {
        const ctx = ensureCtx();
        if (ctx && ctx.state === 'suspended') {
          const r = ctx.resume();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        }
      } catch (e) { /* ignore */ }
      if (unlocked) return;
      unlocked = true;
      warmEl(soundChoiceKey());
    }

    function play(force, choiceOverride) {
      if (!force && settings.notifySound === false) return false;
      const key = choiceOverride || soundChoiceKey();
      if (key === 'chime' || soundAvail[key] === 'missing') return playSynth();
      const el = getAudioEl(key);
      if (!el) return playSynth();
      try {
        warmToken++;                   // 진행 중이던 무음 워밍은 여기서 무효
        el.volume = 1;
        el.currentTime = 0;
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            const name = err && err.name;
            // 파일이 없거나 깨졌을 때만 ‘없음’으로 표시 (자동재생 차단·빠른 재시도 중단은 아님)
            if (name !== 'NotAllowedError' && name !== 'AbortError') {
              soundAvail[key] = 'missing';
              refreshSettingsIfOpen();
            }
            playSynth();                 // 어떤 이유로든 MP3가 안 되면 기본 차임으로 대체
          });
        }
        return true;
      } catch (e) { return playSynth(); }
    }

    /* ---------- 앱 내 알림 배너 ---------- */
    function banner(opts) {
      const root = document.getElementById('notify-root');
      if (!root) return null;
      const o = opts || {};
      const el = document.createElement('div');
      el.className = 'notify-banner' + (o.className ? ' ' + o.className : '');
      el.setAttribute('role', 'status');
      el.innerHTML =
        '<span class="notify-emoji" aria-hidden="true">' + esc(o.emoji || '🔔') + '</span>' +
        '<span class="notify-text">' +
          '<strong class="notify-title">' + esc(o.title || '알림') + '</strong>' +
          (o.body ? '<span class="notify-body">' + esc(o.body) + '</span>' : '') +
        '</span>' +
        '<button type="button" class="notify-x" aria-label="알림 닫기">✕</button>';
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        el.classList.add('out');
        setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
      };
      el.querySelector('.notify-x').addEventListener('click', (e) => { e.stopPropagation(); close(); });
      el.addEventListener('click', () => {
        try { if (typeof o.onClick === 'function') o.onClick(); } catch (e) { /* ignore */ }
        close();
      });
      root.appendChild(el);
      while (root.children.length > 3) root.removeChild(root.firstChild);
      setTimeout(close, o.duration || 4200);
      return el;
    }

    function notify(opts) {
      const o = opts || {};
      if (!o.force) {
        if (o.kind === 'chat' && settings.notifyChat === false) return false;
        if (o.kind === 'chore' && settings.notifyChore === false) return false;
        if (o.kind === 'poll' && settings.notifyPoll === false) return false;
      }
      if (settings.notifySound !== false) play();
      banner(o);
      return true;
    }

    function test() {
      const key = soundChoiceKey();
      const label = NOTIFY_SOUNDS[key].label;
      play(true);
      const ready = key === 'chime' ? true : soundAvail[key] !== 'missing';
      banner({
        emoji: '🔔',
        title: '알림음 테스트 · ' + label,
        body: !ready ? '음성 파일이 없어 기본 차임으로 대신 울려요'
          : (key === 'chime' ? '기본 차임으로 울려요' : '“' + label + '” 목소리 알림음으로 울려요 🎤'),
        duration: 3600
      });
      return key;
    }

    /* ---------- 웹 푸시 기반 (서비스 워커 · 권한 · 구독) ---------- */
    function pushStatus() {
      if (!pushOriginOK() || !('Notification' in window) || !('serviceWorker' in navigator)) {
        const detail = !pushOriginOK()
          ? '지금 주소(' + location.protocol + ')에서는 웹 푸시를 켤 수 없어요. Cloudflare Pages 같은 HTTPS 주소에서 열면 켜져요.'
          : '이 브라우저는 웹 푸시를 지원하지 않아요. 안드로이드 Chrome 또는 PC Chrome을 써 주세요.';
        return { key: 'unavailable', label: 'HTTPS 배포 후 사용 가능', detail: detail };
      }
      const perm = (Notification.permission === 'granted' || permGranted) ? 'granted' : Notification.permission;
      if (perm === 'granted') {
        return { key: 'granted', label: '허용됨', detail: (pushSub ? '푸시 구독도 준비됐어요. ' : '') + '이 기기에서 알림을 받을 수 있어요.' };
      }
      if (perm === 'denied') {
        return { key: 'denied', label: '차단됨', detail: '브라우저 주소창 옆 사이트 설정에서 알림을 ‘허용’으로 바꾼 뒤 새로고침해 주세요.' };
      }
      return { key: 'default', label: '아직 안 켬', detail: '아래 버튼을 누르면 알림 권한을 물어봐요.' };
    }

    function urlBase64ToUint8Array(base64String) {
      const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(base64);
      const arr = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
      return arr;
    }

    async function registerSW() {
      if (!pushOriginOK() || !('serviceWorker' in navigator)) return null;
      if (pushReg) return pushReg;
      try {
        swState = 'registering';
        const reg = await navigator.serviceWorker.register(NOTIFY_SW_URL, { scope: './' });
        pushReg = reg;
        swState = 'ready';
        if (!swHooked) {
          swHooked = true;
          navigator.serviceWorker.addEventListener('message', (ev) => {
            const d = ev.data || {};
            if (d.type === 'NOTIFICATION_CLICK') {
              const tab = { chat: 'chat', chore: 'chores', poll: 'polls' }[d.kind];
              if (tab) switchTab(tab);
            }
          });
        }
        return reg;
      } catch (err) {
        swState = 'error';
        console.warn('서비스 워커를 등록하지 못했어요:', err);
        return null;
      }
    }

    async function showLocalTestNotification(reg) {
      const title = '🏡 우리 가족 허브';
      const options = {
        body: '알림이 잘 도착해요! 🔔',
        icon: './icons/icon-192.png',
        badge: './icons/badge-72.png',
        tag: 'family-hub-test',
        data: { url: './index.html', kind: 'notice' }
      };
      try {
        let r = reg;
        if (!r) r = await registerSW();
        if (r) {
          try { await Promise.race([navigator.serviceWorker.ready, wait(1500)]); } catch (e) { /* ignore */ }
          await r.showNotification(title, options);
          return true;
        }
      } catch (e) { /* 아래 new Notification로 한 번 더 시도 */ }
      try { new Notification(title, options); return true; } catch (e) { return false; }
    }

    /* ---------- 웹 푸시 구독을 Supabase(push_subscriptions)에 등록 ---------- */
    function pushRowId(endpoint) {
      /* endpoint마다 같은 값이 나오는 짧은 id (주소는 로그·화면에 남기지 않아요) */
      const s = String(endpoint || '');
      let h = 5381;
      for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
      return 'ps_' + h.toString(36) + '_' + s.length.toString(36);
    }

    async function savePushSubscription(sub, memberId) {
      /* Supabase REST로 구독을 upsert (endpoint 기준). 실패해도 앱 동작은 막지 않아요. */
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY || mode !== 'cloud' || !sub) return false;
      try {
        const json = typeof sub.toJSON === 'function' ? sub.toJSON() : { endpoint: sub.endpoint, keys: sub.keys || {} };
        const keys = json.keys || {};
        if (!json.endpoint || !keys.p256dh || !keys.auth) return false;
        const row = {
          id: pushRowId(json.endpoint),
          family_code: FAMILY_CODE,
          member_id: memberId || null,
          endpoint: json.endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          user_agent: String(navigator.userAgent || '').slice(0, 300),
          updated_at: new Date().toISOString()
        };
        const res = await fetch(SUPABASE_URL + '/rest/v1/push_subscriptions?on_conflict=endpoint', {
          method: 'POST',
          headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify(row)
        });
        if (!res.ok) { console.warn('push_subscriptions 저장 실패:', res.status); return false; }
        return true;
      } catch (e) { console.warn('push_subscriptions 저장 오류:', e); return false; }
    }

    function pushPermOK() {
      return typeof Notification !== 'undefined' && (Notification.permission === 'granted' || permGranted);
    }

    async function ensurePushSubscribed() {
      /* 권한이 이미 허용돼 있고 VAPID 공개 키가 있으면 구독을 확인/생성해 서버에 등록해요 */
      if (!NOTIFY_VAPID_KEY || !pushOriginOK() || !('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return null;
      if (!pushPermOK()) return null;
      const reg = pushReg || await registerSW();
      if (!reg || !reg.pushManager) return null;
      try {
        const existing = await reg.pushManager.getSubscription();
        pushSub = existing || await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(NOTIFY_VAPID_KEY)
        });
        await savePushSubscription(pushSub, settings.currentMemberId || '');
        return pushSub;
      } catch (e) { console.warn('웹 푸시 구독을 준비하지 못했어요:', e); return null; }
    }

    async function syncPushMember(memberId) {
      /* ‘지금 나는 누구?’가 바뀌면 이 기기의 구독 member_id를 새 사람으로 바꿔요 */
      if (!NOTIFY_VAPID_KEY || !pushOriginOK() || !('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return false;
      if (!pushPermOK()) return false;
      try {
        const reg = pushReg || await registerSW();
        if (!reg || !reg.pushManager) return false;
        const sub = pushSub || await reg.pushManager.getSubscription();
        if (!sub) return false;
        pushSub = sub;
        return await savePushSubscription(sub, memberId || '');
      } catch (e) { return false; }
    }

    async function enablePush() {
      const st = pushStatus();
      if (st.key === 'unavailable') {
        toast('📲 휴대폰 알림은 HTTPS로 배포한 뒤에 켤 수 있어요.', 'long');
        refreshSettingsIfOpen();
        return;
      }
      // 이미 차단된 상태라면 브라우저가 따로 묻지 않고 곧바로 ‘denied’를 돌려줘요 → 아래에서 안내해요
      let perm = Notification.permission;
      if (perm !== 'granted') {
        try { perm = await Notification.requestPermission(); } catch (e) { perm = Notification.permission; }
      }
      if (perm !== 'granted') {
        toast(Notification.permission === 'denied'
          ? '알림이 차단돼 있어요. 주소창 옆 사이트 설정에서 알림을 ‘허용’으로 바꿔 주세요.'
          : '알림 권한이 허용되지 않았어요. 나중에 다시 시도할 수 있어요.', 'long');
        refreshSettingsIfOpen();
        return;
      }
      permGranted = true;
      const reg = await registerSW();
      let subMsg = '';
      if (NOTIFY_VAPID_KEY && reg && reg.pushManager) {
        try {
          const existing = await reg.pushManager.getSubscription();
          pushSub = existing || await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(NOTIFY_VAPID_KEY)
          });
          const saved = await savePushSubscription(pushSub, settings.currentMemberId || '');
          subMsg = saved ? ' 이제 앱을 닫아도 잠금화면으로 알림이 와요.' : ' 푸시 구독은 됐고, 서버 등록은 다음에 다시 시도할게요.';
        } catch (e) { console.warn('웹 푸시 구독을 준비하지 못했어요:', e); }
      }
      const shown = await showLocalTestNotification(reg);
      refreshSettingsIfOpen();
      toast(shown ? ('📲 휴대폰 알림이 허용됐어요! 테스트 알림을 보냈어요.' + subMsg)
        : '📲 알림은 허용됐지만 이 브라우저에서는 테스트 알림이 보이지 않았어요.', shown ? 'success' : 'long');
    }

    function init() {
      probeSounds();
      registerSW().then(() => {
        refreshSettingsIfOpen();
        // 이미 알림을 허용해 둔 기기라면 구독을 확인하고 서버(push_subscriptions)에 다시 등록해 둬요
        if (NOTIFY_VAPID_KEY && pushOriginOK() && pushPermOK()) ensurePushSubscribed();
      }).catch(() => {});
    }

    function stateInfo() {
      const key = soundChoiceKey();
      return {
        sound: settings.notifySound !== false,
        chat: settings.notifyChat !== false,
        chore: settings.notifyChore !== false,
        poll: settings.notifyPoll !== false,
        soundChoice: key,
        soundLabel: NOTIFY_SOUNDS[key].label,
        soundAvail: Object.assign({}, soundAvail),
        optionReady: key === 'chime' ? true : soundAvail[key] !== 'missing',
        push: pushStatus(),
        swState: swState,
        vapidKey: !!NOTIFY_VAPID_KEY
      };
    }

    return {
      init: init, unlock: unlock, warm: warmEl, play: play, notify: notify, banner: banner, test: test,
      enablePush: enablePush, pushStatus: pushStatus, registerSW: registerSW, probeSounds: probeSounds,
      syncPushMember: syncPushMember, ensurePushSubscribed: ensurePushSubscribed,
      state: stateInfo, refreshSettingsIfOpen: refreshSettingsIfOpen
    };
  })();

  /* ---------- 가족 모두에게 웹 푸시 보내기 (앱이 닫혀 있어도 잠금화면 알림) ----------
     POST /api/push 가 이 가족의 구독 중 ‘보낸 사람(member_id)이 아닌 기기’에만 전송해요.
     실패해도 채팅·할 일 저장은 절대 막지 않는 fire-and-forget. */
  function sendFamilyPush(kind, title, body, url) {
    try {
      if (mode !== 'cloud') return;                       // 로컬 체험 모드에는 /api/push 서버가 없어요
      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
      const payload = {
        familyCode: FAMILY_CODE,
        kind: kind,
        senderId: settings.currentMemberId || '',
        title: String(title || '우리 가족 허브'),
        body: String(body || '').replace(/\s+/g, ' ').slice(0, 200),
        url: url || './index.html'
      };
      fetch('./api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify(payload)
      }).then((r) => { if (!r.ok) console.warn('웹 푸시 요청 실패:', r.status); }).catch(() => {});
    } catch (e) { /* 푸시 실패는 앱 동작에 영향을 주지 않아요 */ }
  }

  /* ---------- 누가 알림을 보내왔을 때 (다른 가족의 새 글·할 일·투표) ---------- */
  function notifyIncomingMessage(msg) {
    if (!msg) return;
    const myId = settings.currentMemberId;
    if (myId && msg.author_id === myId) return;                 // 내가 보낸 글은 알림 X
    const author = state.family_members.find((m) => m.id === msg.author_id);
    const name = author ? author.name : '가족';
    const emoji = author && author.emoji ? author.emoji : '💬';
    NOTIFY.notify({
      kind: 'chat',
      emoji: msg.pinned ? '📌' : emoji,
      title: msg.pinned ? ('📌 공지 · ' + name) : ('💬 ' + name),
      body: chatPreviewText(msg).slice(0, 90),
      onClick: () => switchTab('chat')
    });
  }

  function notifyIncomingChore(c, prev) {
    if (!c) return;
    const myId = settings.currentMemberId;
    if (!myId || c.assignee_id !== myId) return;                // 내가 담당자인 할 일만
    if (prev && prev.assignee_id === myId) return;              // 이미 내 할 일이던 것(수정)은 X
    if (c.done) return;
    NOTIFY.notify({
      kind: 'chore',
      emoji: '✅',
      title: '✅ 새 할 일이 나에게 왔어요',
      body: String(c.title || '') + (c.due_date ? ' · ' + fmtDateShort(c.due_date) : ''),
      onClick: () => switchTab('chores')
    });
  }

  function notifyIncomingPoll(p) {
    if (!p) return;
    if (p.status && p.status !== 'open') return;
    NOTIFY.notify({
      kind: 'poll',
      emoji: '🍽️',
      title: '🍽️ 새 식당 투표가 열렸어요',
      body: String(p.title || ''),
      onClick: () => switchTab('polls')
    });
  }

  /* 실시간(Realtime) 변경 한 건이 알림 대상인지 판단해요 */
  function handleRealtimeNotify(table, eventType, row, prev) {
    if (!row) return;
    if (table === 'messages') {
      if (eventType === 'INSERT') notifyIncomingMessage(row);
      else if (eventType === 'UPDATE' && row.pinned && (!prev || !prev.pinned)) notifyIncomingMessage(row);
    } else if (table === 'chores') {
      notifyIncomingChore(row, eventType === 'UPDATE' ? prev : null);
    } else if (table === 'restaurant_polls') {
      if (eventType === 'INSERT') notifyIncomingPoll(row);
    }
  }

  /* 로컬 체험 모드: 같은 브라우저의 ‘다른 탭’이 데이터를 바꾼 것을 감지해 똑같이 알려 줘요 */
  function notifyLocalDiff(prev) {
    const prevMsgs = new Set((prev.messages || []).map((m) => m.id));
    (state.messages || []).forEach((m) => { if (!prevMsgs.has(m.id)) notifyIncomingMessage(m); });

    const prevChores = new Map((prev.chores || []).map((c) => [c.id, c]));
    (state.chores || []).forEach((c) => {
      const p = prevChores.get(c.id);
      if (!p) notifyIncomingChore(c, null);
      else if (p.assignee_id !== c.assignee_id) notifyIncomingChore(c, p);
    });

    const prevPolls = new Set((prev.restaurant_polls || []).map((p) => p.id));
    (state.restaurant_polls || []).forEach((p) => { if (!prevPolls.has(p.id)) notifyIncomingPoll(p); });
  }

  /* ===================================================================
     8. 렌더링 — 헤더 · 탭
     =================================================================== */
  function renderHeader() {
    if (dom.headerDate) dom.headerDate.textContent = fmtKoreanDate(todayStr());
    const m = getCurrentMember();
    if (m) {
      dom.headerAvatar.textContent = m.emoji;
      dom.headerAvatar.style.background = hexToRgba(m.color, 0.18);
      dom.headerAvatar.style.borderColor = hexToRgba(m.color, 0.5);
      dom.headerUserName.textContent = m.name;
    } else {
      dom.headerAvatar.textContent = '🙂';
      dom.headerAvatar.style.background = '#F3E6DC';
      dom.headerAvatar.style.borderColor = 'transparent';
      dom.headerUserName.textContent = '누구?';
    }
  }

  function buildTabs() {
    const html = TABS.map(t =>
      '<button type="button" class="tab-btn" data-tab="' + t.id + '" aria-label="' + escAttr(t.label) + ' 탭">' +
        '<span class="tab-emoji" aria-hidden="true">' + t.emoji + '</span>' +
        '<span class="tab-label">' + esc(t.label) + '</span>' +
      '</button>').join('');
    dom.desktopTabs.innerHTML = html;
    dom.mobileTabs.innerHTML = html;
    $$('.tabbar').forEach(nav => {
      nav.addEventListener('click', (e) => {
        const b = e.target.closest('.tab-btn');
        if (b && b.dataset.tab) switchTab(b.dataset.tab);
      });
    });
  }

  function renderTabs() {
    $$('.tabbar .tab-btn').forEach(btn => {
      const active = !ui.settingsOpen && btn.dataset.tab === ui.tab;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });
    if (dom.btnSettings) {
      dom.btnSettings.classList.toggle('active', !!ui.settingsOpen);
      dom.btnSettings.setAttribute('aria-expanded', ui.settingsOpen ? 'true' : 'false');
    }
  }

  function ensureActiveTabVisible() {
    if (!dom.mobileTabs) return;
    const active = dom.mobileTabs.querySelector('.tab-btn.active');
    if (active && typeof active.scrollIntoView === 'function') {
      try { active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) { /* ignore */ }
    }
  }

  function showView(name) {
    $$('.view').forEach(v => v.classList.toggle('active', v.dataset.view === name));
    if (dom.app) dom.app.classList.toggle('tab-ai', name === 'ai');
  }

  function switchTab(id) {
    if (!TABS.some(t => t.id === id)) return;
    ui.settingsOpen = false;
    ui.tab = id;
    settings.lastTab = id;
    saveSettings();
    showView(id);
    renderAll();
    ensureActiveTabVisible();
    if (id === 'chat') requestAnimationFrame(scrollChatToBottom);
    if (id === 'ai') { requestAnimationFrame(scrollAIMessages); refreshAiUsage(); }
  }

  function openSettings() {
    ui.settingsOpen = true;
    showView('settings');
    renderAll();
    const v = document.getElementById('view-settings');
    if (v) v.scrollTop = 0;
  }
  function closeSettings() {
    ui.settingsOpen = false;
    showView(ui.tab);
    renderAll();
    ensureActiveTabVisible();
  }
  function toggleSettings() { if (ui.settingsOpen) closeSettings(); else openSettings(); }

  function updateChatPlaceholder() {
    if (!dom.chatInput) return;
    const m = getCurrentMember();
    dom.chatInput.placeholder = m ? (m.name + ' — 메시지 남기기…') : '메시지 남기기…';
  }

  let renderScheduled = false;
  function scheduleRender() {
    if (renderScheduled) return;
    renderScheduled = true;
    requestAnimationFrame(() => {
      renderScheduled = false;
      try { renderAll(); } catch (e) { console.error(e); }
    });
  }

  function renderAll() {
    if (!dom.app) return;
    renderHeader();
    renderTabs();
    renderChat();
    renderCalendar();
    renderPolls();
    renderChores();
    renderGames();
    renderYoutube();
    renderStudy();
    renderAI();
    renderSettings();
    if (dom.welcomeOverlay && dom.welcomeOverlay.classList.contains('open')) renderWelcomeMembers();
    updateChatPlaceholder();
    renderEmojiPicker();
    renderAttachMenu();
    renderComposerAttachment();
  }

  /* ===================================================================
     9. 렌더링 — 채팅
     =================================================================== */

  /* ---------- 채팅 첨부 미디어 도우미 ---------- */
  function fileExtOf(name) {
    const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || '').trim());
    return m ? m[1].toLowerCase() : '';
  }
  function replaceExt(name, ext) {
    const s = String(name || '').trim() || 'photo';
    const base = /\.[^./\\]+$/.test(s) ? s.replace(/\.[^./\\]+$/, '') : s;
    return base + '.' + ext;
  }
  function formatBytes(n) {
    const v = Number(n) || 0;
    if (v <= 0) return '';
    if (v < 1024) return v + ' B';
    if (v < 1024 * 1024) return Math.round(v / 1024) + ' KB';
    return (Math.round(v / (1024 * 1024) * 10) / 10) + ' MB';
  }
  function fileIconFor(name) {
    const ext = fileExtOf(name);
    if (ext === 'pdf') return '📕';
    if (['doc', 'docx', 'hwp', 'hwpx', 'txt', 'rtf', 'odt', 'md'].indexOf(ext) >= 0) return '📘';
    if (['xls', 'xlsx', 'csv', 'numbers'].indexOf(ext) >= 0) return '📗';
    if (['ppt', 'pptx', 'key'].indexOf(ext) >= 0) return '📙';
    if (['zip', 'rar', '7z', 'tar', 'gz', 'alz', 'egg'].indexOf(ext) >= 0) return '📦';
    if (['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac'].indexOf(ext) >= 0) return '🎵';
    if (['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v', '3gp'].indexOf(ext) >= 0) return '🎬';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp', 'svg'].indexOf(ext) >= 0) return '🖼️';
    return '📎';
  }
  function chatPreviewText(msg) {
    const t = String((msg && msg.text) || '').replace(/\s+/g, ' ').trim();
    if (t) return t;
    if (msg && msg.attachment_type === 'image') return '📷 사진을 보냈어요';
    if (msg && msg.attachment_type === 'file') return '📎 ' + ((msg && msg.attachment_name) || '파일');
    return '';
  }
  function splitGraphemes(s) {
    try {
      if (window.Intl && typeof Intl.Segmenter === 'function') {
        const seg = new Intl.Segmenter('ko', { granularity: 'grapheme' });
        const out = [];
        for (const part of seg.segment(s)) out.push(part.segment);
        return out;
      }
    } catch (e) { /* fallback */ }
    return Array.from(s);
  }
  function isEmojiOnlyText(text) {
    if (!EMOJI_GRAPHEME_RE) return false;
    const s = String(text || '').trim();
    if (!s) return false;
    const compact = s.replace(/\s+/g, '');
    const gs = splitGraphemes(compact);
    if (!gs.length || gs.length > 3) return false;
    for (let i = 0; i < gs.length; i++) {
      if (!EMOJI_GRAPHEME_RE.test(gs[i])) return false;
    }
    return true;
  }
  function mediaPathFromUrl(url) {
    const s = String(url || '');
    if (!s || s.indexOf('data:') === 0) return '';
    const marker = '/' + CHAT_MEDIA_BUCKET + '/';
    const idx = s.indexOf(marker);
    if (idx < 0) return '';
    let rest = s.slice(idx + marker.length).split('?')[0];
    try { rest = decodeURIComponent(rest); } catch (e) { /* keep */ }
    return rest;
  }
  function buildMediaPath(name, contentType) {
    let ext = fileExtOf(name);
    if (!ext) {
      const sub = String(contentType || '').split('/')[1] || '';
      ext = sub.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || 'bin';
    }
    const rand = Math.random().toString(36).slice(2, 8);
    return FAMILY_CODE + '/' + Date.now() + '-' + rand + '.' + ext;
  }

  /* ---------- 이모지 피커 (😊 버튼) ---------- */
  function emojiRecentList() {
    const r = Array.isArray(settings.emojiRecent) ? settings.emojiRecent.filter(Boolean) : [];
    return r.length ? r.slice(0, 24) : EMOJI_DEFAULT_RECENT.slice();
  }
  function pushEmojiRecent(emoji) {
    const cur = Array.isArray(settings.emojiRecent) ? settings.emojiRecent.filter(Boolean) : [];
    settings.emojiRecent = [emoji].concat(cur.filter(e => e !== emoji)).slice(0, 24);
    saveSettings();
  }
  function renderEmojiPicker() {
    if (!dom.emojiPicker) return;
    dom.emojiPicker.hidden = !ui.emojiOpen;
    if (dom.chatEmojiBtn) {
      dom.chatEmojiBtn.classList.toggle('active', !!ui.emojiOpen);
      dom.chatEmojiBtn.setAttribute('aria-expanded', ui.emojiOpen ? 'true' : 'false');
    }
    if (!ui.emojiOpen) return;
    let cat = EMOJI_CATEGORIES.find(c => c.id === ui.emojiTab);
    if (!cat) { cat = EMOJI_CATEGORIES[0]; ui.emojiTab = cat.id; }
    dom.emojiTabs.innerHTML = EMOJI_CATEGORIES.map(c =>
      '<button type="button" class="emoji-tab' + (c.id === ui.emojiTab ? ' active' : '') + '" role="tab" aria-selected="' + (c.id === ui.emojiTab ? 'true' : 'false') + '" data-action="emoji-tab" data-tab="' + escAttr(c.id) + '">' + esc(c.label) + '</button>'
    ).join('');
    const list = cat.id === 'recent' ? emojiRecentList() : cat.emojis;
    dom.emojiGrid.innerHTML = list.length
      ? list.map(e => '<button type="button" class="emoji-cell" data-action="emoji-pick" data-emoji="' + escAttr(e) + '" aria-label="' + escAttr(e) + ' 이모지 넣기">' + esc(e) + '</button>').join('')
      : '<div class="emoji-empty">아직 자주 쓰는 이모지가 없어요.<br>이모지를 탭하면 여기에 모여요!</div>';
  }
  function renderAttachMenu() {
    if (!dom.attachMenu) return;
    dom.attachMenu.hidden = !ui.attachOpen;
    if (dom.chatAttachBtn) {
      dom.chatAttachBtn.classList.toggle('active', !!ui.attachOpen);
      dom.chatAttachBtn.setAttribute('aria-expanded', ui.attachOpen ? 'true' : 'false');
    }
  }
  function toggleEmojiPicker(force) {
    const next = typeof force === 'boolean' ? force : !ui.emojiOpen;
    ui.emojiOpen = next;
    if (next) ui.attachOpen = false;
    renderEmojiPicker();
    renderAttachMenu();
  }
  function toggleAttachMenu(force) {
    const next = typeof force === 'boolean' ? force : !ui.attachOpen;
    ui.attachOpen = next;
    if (next) ui.emojiOpen = false;
    renderAttachMenu();
    renderEmojiPicker();
  }
  /* 커서 위치에 이모지 삽입 (입력창이 이미 포커스일 때만 포커스를 유지해 모바일 키보드가 튀지 않게) */
  function insertEmoji(emoji) {
    const el = dom.chatInput;
    if (!el) return;
    const wasFocused = document.activeElement === el;
    let start = el.selectionStart, end = el.selectionEnd;
    if (typeof start !== 'number' || typeof end !== 'number') { start = el.value.length; end = el.value.length; }
    if (start > el.value.length) start = el.value.length;
    if (end > el.value.length) end = el.value.length;
    if (end < start) end = start;
    const maxLen = el.maxLength && el.maxLength > 0 ? el.maxLength : 1000;
    let next = el.value.slice(0, start) + emoji + el.value.slice(end);
    if (next.length > maxLen) next = next.slice(0, maxLen);
    el.value = next;
    const pos = Math.min(start + emoji.length, next.length);
    try { el.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
    if (wasFocused) { try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    autoGrow(el, 120);
  }
  function pickEmoji(emoji) {
    if (!emoji) return;
    pushEmojiRecent(emoji);
    insertEmoji(emoji);
    if (ui.emojiTab === 'recent') renderEmojiPicker();
  }

  /* ---------- 사진 자동 압축 (최대 1600px · JPEG 0.82) ---------- */
  function loadImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      let url = '';
      try { url = URL.createObjectURL(blob); } catch (e) { reject(new Error('이미지를 읽지 못했어요.')); return; }
      const img = new Image();
      img.onload = () => resolve({ img: img, url: url });
      img.onerror = () => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } reject(new Error('이미지를 읽지 못했어요.')); };
      img.src = url;
    });
  }
  async function prepareImageFile(file) {
    const type = String(file.type || '').toLowerCase();
    const origName = file.name || ('photo-' + Date.now() + '.jpg');
    // GIF는 애니메이션을 살리려고 원본 그대로
    if (type === 'image/gif') {
      return { blob: file, name: origName, contentType: 'image/gif', compressed: false };
    }
    let loaded = null;
    try { loaded = await loadImageFromBlob(file); } catch (e) { loaded = null; }
    if (!loaded) {
      // 브라우저가 못 읽는 형식(HEIC 등) → 10MB 이하면 원본 그대로 올려요
      if (file.size <= CHAT_FILE_MAX) {
        return { blob: file, name: origName, contentType: type || 'application/octet-stream', compressed: false };
      }
      throw new Error('사진을 변환하지 못했어요. 10MB 이하 사진을 골라 주세요.');
    }
    try {
      const img = loaded.img;
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (!w || !h) throw new Error('사진 크기를 읽지 못했어요.');
      const maxSide = Math.max(w, h);
      // 이미 작은 PNG/WebP(투명도 보존)는 그대로
      if ((type === 'image/png' || type === 'image/webp') && maxSide <= IMG_MAX_DIM && file.size <= 1.2 * 1024 * 1024) {
        return { blob: file, name: origName, contentType: type, compressed: false };
      }
      // 이미 작은 JPEG도 다시 압축하지 않음
      if (type === 'image/jpeg' && maxSide <= IMG_MAX_DIM && file.size <= 250 * 1024) {
        return { blob: file, name: origName, contentType: 'image/jpeg', compressed: false };
      }
      const scale = Math.min(1, IMG_MAX_DIM / maxSide);
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = tw; canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('사진을 줄이지 못했어요.');
      ctx.fillStyle = '#ffffff';                 // 투명 PNG → 흰 배경
      ctx.fillRect(0, 0, tw, th);
      ctx.imageSmoothingEnabled = true;
      try { ctx.imageSmoothingQuality = 'high'; } catch (e) { /* ignore */ }
      ctx.drawImage(img, 0, 0, tw, th);
      const blob = await new Promise(resolve => { try { canvas.toBlob(resolve, 'image/jpeg', IMG_JPEG_QUALITY); } catch (e) { resolve(null); } });
      if (!blob) throw new Error('사진을 변환하지 못했어요.');
      if (blob.size > CHAT_FILE_MAX) throw new Error('사진을 10MB 이하로 줄이지 못했어요. 다른 사진을 골라 주세요.');
      // 원본이 더 작고 10MB 이하면 원본 유지 (용량이 오히려 커지는 것 방지)
      if (blob.size >= file.size && file.size <= CHAT_FILE_MAX && type !== 'image/png' && type !== 'image/webp') {
        return { blob: file, name: origName, contentType: type || 'image/jpeg', compressed: false };
      }
      return { blob: blob, name: replaceExt(origName, 'jpg'), contentType: 'image/jpeg', compressed: true };
    } finally {
      try { URL.revokeObjectURL(loaded.url); } catch (e) { /* ignore */ }
    }
  }
  function setComposerPreparing(text) {
    ui.composerPreparing = text || '';
    renderComposerAttachment();
  }
  async function applyImageFile(file) {
    if (!file) return;
    if (!getCurrentMember()) { openMemberPicker(); return; }
    if (file.size > 60 * 1024 * 1024) { toast('사진이 너무 커요. 60MB 이하 사진을 골라 주세요.', 'error'); return; }
    setComposerPreparing('사진 준비 중…');
    try {
      const out = await prepareImageFile(file);
      if (out.blob.size > CHAT_FILE_MAX) { setComposerPreparing(''); toast('10MB 이하 사진만 보낼 수 있어요', 'error'); return; }
      setComposerPreparing('');
      setComposerAttachment({
        kind: 'image', blob: out.blob, name: out.name, size: out.blob.size,
        contentType: out.contentType, previewUrl: URL.createObjectURL(out.blob)
      });
    } catch (err) {
      setComposerPreparing('');
      toast((err && err.message) ? err.message : '사진을 불러오지 못했어요.', 'error');
    }
  }
  function applyAnyFile(file) {
    if (!file) return;
    if (!getCurrentMember()) { openMemberPicker(); return; }
    const ext = fileExtOf(file.name);
    if (ext && DANGEROUS_EXT.indexOf(ext) >= 0) {
      toast('안전을 위해 실행 파일(.' + ext + ')은 보낼 수 없어요.', 'error');
      return;
    }
    if (file.size > CHAT_FILE_MAX) { toast('10MB 이하 파일만 보낼 수 있어요', 'error'); return; }
    if (file.size === 0) { toast('빈 파일은 보낼 수 없어요.', 'error'); return; }
    setComposerPreparing('');
    setComposerAttachment({
      kind: 'file', blob: file, name: file.name || 'file', size: file.size,
      contentType: file.type || 'application/octet-stream'
    });
  }

  /* ---------- 입력바 첨부 미리보기 ---------- */
  function clearComposerAttachment() {
    const a = ui.composerAttachment;
    if (a && a.previewUrl) { try { URL.revokeObjectURL(a.previewUrl); } catch (e) { /* ignore */ } }
    ui.composerAttachment = null;
    ui.composerPreparing = '';
    renderComposerAttachment();
  }
  function setComposerAttachment(att) {
    const prev = ui.composerAttachment;
    if (prev && prev.previewUrl && prev.previewUrl !== (att && att.previewUrl)) { try { URL.revokeObjectURL(prev.previewUrl); } catch (e) { /* ignore */ } }
    ui.composerAttachment = att;
    ui.composerPreparing = '';
    renderComposerAttachment();
    if (ui.emojiOpen) toggleEmojiPicker(false);
  }
  function renderComposerAttachment() {
    const el = dom.composerAttach;
    if (!el) return;
    if (ui.composerPreparing) {
      el.hidden = false;
      el.innerHTML = '<div class="attach-chip preparing"><span class="pending-spin" aria-hidden="true"></span><span class="attach-chip-info"><span class="attach-chip-name">' + esc(ui.composerPreparing) + '</span></span></div>';
      return;
    }
    const a = ui.composerAttachment;
    if (!a) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const thumb = (a.kind === 'image' && a.previewUrl)
      ? '<img class="attach-thumb" src="' + escAttr(a.previewUrl) + '" alt="보낼 사진 미리보기">'
      : '<span class="attach-ico" aria-hidden="true">' + fileIconFor(a.name) + '</span>';
    const sub = (a.kind === 'image' ? '사진 · ' : '파일 · ') + (formatBytes(a.size) || '크기 미상');
    el.innerHTML = '<div class="attach-chip">' + thumb +
      '<span class="attach-chip-info"><span class="attach-chip-name">' + esc(a.name) + '</span><span class="attach-chip-sub">' + esc(sub) + ' · ➤ 를 누르면 보내요</span></span>' +
      '<button type="button" class="attach-remove" data-action="attach-remove" aria-label="첨부 취소" title="첨부 취소">✕</button></div>';
  }
  function updateComposerBusy() {
    if (dom.chatSend) dom.chatSend.disabled = !!ui.uploadingMedia;
  }
  function pendingUploadHTML() {
    const pu = ui.pendingUpload;
    if (!pu) return '';
    const label = pu.kind === 'image' ? '사진 올리는 중…' : ('파일 올리는 중…');
    const thumb = (pu.kind === 'image' && pu.previewUrl) ? '<img class="msg-img pending-img" src="' + escAttr(pu.previewUrl) + '" alt="">' : '';
    return '<div class="msg-row mine msg-pending-row">' +
      '<div class="msg-main"><div class="msg-line">' +
        '<div class="bubble bubble-mine has-media pending-bubble">' + thumb +
          '<div class="msg-pending"><span class="pending-spin" aria-hidden="true"></span><span>' + esc(label) + (pu.kind === 'file' && pu.name ? ' ' + esc(pu.name) : '') + '</span></div>' +
        '</div>' +
      '</div></div>' +
    '</div>';
  }
  async function sendAttachmentMessage(att, caption, mine) {
    ui.uploadingMedia = true;
    updateComposerBusy();
    ui.pendingUpload = { id: uid(), kind: att.kind, name: att.name, size: att.size, previewUrl: att.kind === 'image' ? att.previewUrl : '', author_id: settings.currentMemberId };
    forceChatScroll = true;
    renderChat();
    scrollChatToBottom();
    try {
      const path = buildMediaPath(att.name, att.contentType);
      const up = await adapter.uploadMedia(path, att.blob, att.contentType || 'application/octet-stream');
      await adapter.insert('messages', {
        author_id: settings.currentMemberId,
        text: caption ? caption.slice(0, 1000) : '',
        pinned: false,
        created_at: nowISO(),
        attachment_url: up.url,
        attachment_type: att.kind,
        attachment_name: att.name,
        attachment_size: att.size
      });
      // 성공: 입력바·임시 말풍선 정리
      const prev = ui.composerAttachment;
      if (prev && prev.previewUrl) { try { URL.revokeObjectURL(prev.previewUrl); } catch (e) { /* ignore */ } }
      ui.composerAttachment = null;
      ui.composerPreparing = '';
      ui.pendingUpload = null;
      ui.uploadingMedia = false;
      if (dom.chatInput) { dom.chatInput.value = ''; autoGrow(dom.chatInput, 120); }
      updateComposerBusy();
      renderAll();
      scrollChatToBottom();
      const pushBody = att.kind === 'image' ? (caption || '📷 사진을 보냈어요') : ('📎 파일: ' + att.name);
      sendFamilyPush('chat', '💬 ' + (mine ? mine.name : '가족'), pushBody, './index.html');
      toast(att.kind === 'image' ? '📷 사진을 보냈어요!' : '📎 파일을 보냈어요!', 'success');
    } catch (err) {
      ui.pendingUpload = null;
      ui.uploadingMedia = false;
      updateComposerBusy();
      renderAll();
      handleAsyncError(err);
    }
  }

  /* ---------- 사진 크게 보기(라이트박스) · 저장 ---------- */
  function openLightbox(url, name) {
    if (!url || !dom.mediaLightbox) return;
    ui.lightbox = { url: url, name: name || '사진' };
    dom.lightboxImg.src = url;
    dom.lightboxImg.alt = name || '사진 크게 보기';
    if (dom.lightboxName) dom.lightboxName.textContent = name || '';
    dom.mediaLightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    if (ui.emojiOpen) toggleEmojiPicker(false);
    if (ui.attachOpen) toggleAttachMenu(false);
  }
  function closeLightbox() {
    if (!dom.mediaLightbox) return;
    dom.mediaLightbox.hidden = true;
    if (dom.lightboxImg) dom.lightboxImg.removeAttribute('src');
    ui.lightbox = null;
    document.body.classList.remove('lightbox-open');
  }
  async function downloadMedia(url, name) {
    if (!url) return;
    const safeName = String(name || 'file').replace(/[\\/:*?"<>|]/g, '_') || 'file';
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl; a.download = safeName; a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch (e) { /* ignore */ } }, 4000);
      toast('⬇️ ' + safeName + ' 저장을 시작했어요.', 'success');
    } catch (err) {
      try { window.open(url, '_blank', 'noopener'); } catch (e) { /* ignore */ }
      toast('새 창에서 열었어요. 길게 눌러 저장해 주세요.', 'long');
    }
  }

  function renderChat() {
    const pinned = state.messages.filter(m => m.pinned).slice().sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
    if (pinned.length) {
      dom.pinnedBar.hidden = false;
      dom.pinnedBar.innerHTML = '<div class="pinned-head">📌 우리 집 공지</div><div class="pinned-list">' +
        pinned.map(m => {
          const a = memberOf(m.author_id);
          return '<div class="pinned-item" style="--mc:' + escAttr(a.color) + '">' +
            '<span class="avatar xs" style="background:' + hexToRgba(a.color, 0.18) + '">' + esc(a.emoji) + '</span>' +
            '<div class="pin-body"><span class="pin-author">' + esc(a.name) + '</span><span class="pin-text">' + esc(chatPreviewText(m)) + '</span></div>' +
            '<button type="button" class="pin-remove" data-action="unpin" data-id="' + escAttr(m.id) + '" aria-label="공지 해제" title="공지 해제">✕</button>' +
          '</div>';
        }).join('') + '</div>';
    } else {
      dom.pinnedBar.hidden = true;
      dom.pinnedBar.innerHTML = '';
    }

    const list = state.messages.slice().sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
    const el = dom.chatList;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
    if (!list.length && !ui.pendingUpload) {
      el.innerHTML = '<div class="chat-empty">' + emptyState('💬', '아직 메시지가 없어요', '첫 메시지를 남겨 가족 대화를 시작해 보세요!') + '</div>';
      return;
    }
    const myId = settings.currentMemberId;
    let html = '';
    let lastDate = null;
    list.forEach(m => {
      const dObj = new Date(m.created_at);
      const dateKey = isNaN(dObj.getTime()) ? '' : toDateStr(dObj);
      if (dateKey && dateKey !== lastDate) {
        let label;
        if (dateKey === todayStr()) label = '오늘 · ' + fmtKoreanDate(dateKey);
        else if (dateKey === addDaysStr(todayStr(), -1)) label = '어제 · ' + fmtKoreanDate(dateKey);
        else label = fmtKoreanDate(dateKey, true);
        html += '<div class="date-divider"><span>' + esc(label) + '</span></div>';
        lastDate = dateKey;
      }
      const a = memberOf(m.author_id);
      const mine = !!myId && m.author_id === myId;
      html += '<div class="msg-row' + (mine ? ' mine' : '') + '" data-id="' + escAttr(m.id) + '">' +
        (mine ? '' : '<div class="avatar msg-avatar" style="background:' + hexToRgba(a.color, 0.2) + '" title="' + escAttr(a.name) + '">' + esc(a.emoji) + '</div>') +
        '<div class="msg-main">' +
          (mine ? '' : '<div class="msg-author" style="color:' + darken(a.color, 0.3) + '">' + esc(a.name) + '</div>') +
          '<div class="msg-line">' +
            (mine ? '<span class="msg-time">' + esc(fmtTimeHM(m.created_at)) + '</span>' : '') +
            chatBubbleHTML(m, mine) +
            (mine ? '' : '<span class="msg-time">' + esc(fmtTimeHM(m.created_at)) + '</span>') +
            '<button type="button" class="msg-more" data-action="msg-menu" data-id="' + escAttr(m.id) + '" aria-label="메시지 메뉴" title="메뉴">⋯</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    });
    html += pendingUploadHTML();
    el.innerHTML = html;
    if (nearBottom || forceChatScroll) {
      forceChatScroll = false;
      el.scrollTop = el.scrollHeight;
    }
  }

  /* 말풍선 내용: ① 단독 이모지는 크게 ② 사진 썸네일(탭→라이트박스) ③ 파일 카드(⬇️ 받기) ④ 일반 텍스트 */
  function chatBubbleHTML(m, mine) {
    const attUrl = String(m.attachment_url || '');
    const attType = String(m.attachment_type || '');
    const attName = m.attachment_name || (attType === 'image' ? '사진' : '파일');
    const hasAtt = !!attUrl && (attType === 'image' || attType === 'file');
    const text = String(m.text == null ? '' : m.text);
    const pin = m.pinned ? '<span class="bubble-pin" aria-label="공지">📌</span>' : '';
    let cls = 'bubble ' + (mine ? 'bubble-mine' : 'bubble-other');
    let inner = '';
    if (hasAtt) {
      cls += ' has-media' + (attType === 'file' ? ' has-file' : ' has-image');
      if (attType === 'image') {
        inner += '<button type="button" class="msg-img-btn" data-action="open-lightbox" data-url="' + escAttr(attUrl) + '" data-name="' + escAttr(attName) + '" aria-label="' + escAttr(attName) + ' 크게 보기">' +
          '<img class="msg-img" src="' + escAttr(attUrl) + '" alt="' + escAttr(attName) + '" loading="lazy"></button>';
      } else {
        const sizeTxt = formatBytes(m.attachment_size) || '파일';
        inner += '<div class="file-card">' +
          '<span class="file-ico" aria-hidden="true">' + fileIconFor(attName) + '</span>' +
          '<div class="file-info"><span class="file-name">' + esc(attName) + '</span>' +
            '<div class="file-meta"><span class="file-size">' + esc(sizeTxt) + '</span>' +
              '<button type="button" class="file-dl" data-action="download-attachment" data-url="' + escAttr(attUrl) + '" data-name="' + escAttr(attName) + '" aria-label="' + escAttr(attName) + ' 받기">⬇️ 받기</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      }
      if (text.trim()) inner += '<div class="msg-caption">' + pin + esc(text) + '</div>';
      else if (pin) inner += '<div class="msg-caption">' + pin + '</div>';
    } else if (isEmojiOnlyText(text)) {
      cls += ' emoji-only';
      inner += pin + esc(text);
    } else {
      inner += pin + esc(text);
    }
    return '<div class="' + cls + '">' + inner + '</div>';
  }

  function scrollChatToBottom() {
    if (!dom.chatList) return;
    dom.chatList.scrollTop = dom.chatList.scrollHeight;
  }

  function autoGrow(el, maxH) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, maxH || 120) + 'px';
  }

  async function sendMessage() {
    const text = (dom.chatInput.value || '').trim();
    const att = ui.composerAttachment;
    if (ui.uploadingMedia) return;
    if (!text && !att) return;
    const mine = getCurrentMember();
    if (!mine) { openMemberPicker(); return; }
    // 첨부가 준비돼 있으면 글자가 비어 있어도 전송! (텍스트는 사진 설명으로 함께 저장)
    if (att) {
      return sendAttachmentMessage(att, text, mine);
    }
    dom.chatInput.value = '';
    autoGrow(dom.chatInput, 120);
    forceChatScroll = true;
    try {
      await adapter.insert('messages', { author_id: settings.currentMemberId, text: text.slice(0, 1000), pinned: false, created_at: nowISO() });
      // 앱을 닫아 둔 가족 폰에도 알림이 가도록 (내 기기는 senderId로 걸러져요)
      sendFamilyPush('chat', '💬 ' + (mine ? mine.name : '가족'), text, './index.html');
      renderAll();
    } catch (err) {
      dom.chatInput.value = text;
      handleAsyncError(err);
    }
  }

  function openMessageMenu(id) {
    const m = state.messages.find(x => x.id === id);
    if (!m) return;
    uiActions('메시지', [
      { emoji: m.pinned ? '📍' : '📌', label: m.pinned ? '공지에서 해제' : '공지로 고정', onSelect: () => togglePinMessage(id) },
      { emoji: '🗑️', label: '메시지 삭제', danger: true, onSelect: () => deleteMessage(id) }
    ]);
  }
  async function togglePinMessage(id) {
    const m = state.messages.find(x => x.id === id);
    if (!m) return;
    const willPin = !m.pinned;
    await adapter.update('messages', id, { pinned: willPin });
    renderAll();
    if (willPin) {
      const author = state.family_members.find(x => x.id === m.author_id);
      sendFamilyPush('chat', '📌 공지 · ' + (author ? author.name : '가족'), chatPreviewText(m), './index.html');
    }
    toast(m.pinned ? '📌 공지에서 해제했어요.' : '📌 공지로 고정했어요!', 'success');
  }
  async function deleteMessage(id) {
    const target = state.messages.find(x => x.id === id) || null;
    const ok = await uiConfirm({ title: '메시지 삭제', message: '이 메시지를 삭제할까요?\n삭제하면 되돌릴 수 없어요.', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('messages', id);
    // 첨부가 있으면 Storage 객체도 함께 정리 (실패해도 메시지 삭제는 그대로 진행)
    if (target && target.attachment_url) {
      try { await adapter.removeMedia(mediaPathFromUrl(target.attachment_url)); } catch (e) { /* ignore */ }
    }
    renderAll();
    toast('메시지를 삭제했어요.');
  }

  /* ===================================================================
     10. 렌더링 — 일정 (캘린더)
     =================================================================== */
  function eventsOnDate(ds) {
    return state.events.filter(e => e.date === ds).slice().sort((a, b) => {
      const ta = a.time || '', tb = b.time || '';
      if (ta === tb) return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      return ta.localeCompare(tb);
    });
  }

  function renderCalendar() {
    if (!ui.calMonth) ui.calMonth = new Date();
    const y = ui.calMonth.getFullYear(), m = ui.calMonth.getMonth();
    dom.calTitle.textContent = y + '년 ' + (m + 1) + '월';
    const first = new Date(y, m, 1);
    const startDow = first.getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(y, m, d));
    while (cells.length % 7 !== 0) cells.push(null);

    const t = todayStr();
    dom.calGrid.innerHTML = cells.map(d => {
      if (!d) return '<div class="cal-cell blank" aria-hidden="true"></div>';
      const ds = toDateStr(d);
      const evs = eventsOnDate(ds);
      const isToday = ds === t, isSel = ds === ui.selectedDate;
      const dow = d.getDay();
      const hol = holidayShort(ds);
      const dots = evs.slice(0, 4).map(e => '<span class="cal-dot" style="background:' + memberOf(e.author_id).color + '"></span>').join('');
      const titles = evs.slice(0, 2).map(e => {
        const a = memberOf(e.author_id);
        return '<span class="cal-ev" style="background:' + hexToRgba(a.color, 0.16) + ';color:' + darken(a.color, 0.3) + '">' + esc(e.title) + '</span>';
      }).join('');
      const cellCls = 'cal-cell' + (dow === 0 ? ' is-sun' : '') + (dow === 6 ? ' is-sat' : '') + (hol ? ' is-holiday' : '') + (isToday ? ' today' : '') + (isSel ? ' selected' : '') + (evs.length ? ' has-ev' : '');
      const aria = fmtKoreanDate(ds) + (hol ? ', 공휴일 ' + holidayNote(ds) : '') + (evs.length ? ', 일정 ' + evs.length + '개' : '');
      return '<button type="button" class="' + cellCls + '" data-action="select-date" data-date="' + ds + '" aria-label="' + escAttr(aria) + '"' + (isSel ? ' aria-pressed="true"' : '') + '>' +
        '<span class="cal-num">' + d.getDate() + '</span>' +
        (hol ? '<span class="cal-holiday" title="' + escAttr(holidayNote(ds)) + '">' + esc(hol) + '</span>' : '') +
        '<span class="cal-dots">' + dots + '</span>' +
        '<span class="cal-evs">' + titles + (evs.length > 2 ? '<span class="cal-more">+' + (evs.length - 2) + '</span>' : '') + '</span>' +
      '</button>';
    }).join('');

    const sel = ui.selectedDate || t;
    dom.agendaTitle.textContent = fmtKoreanDate(sel) + (sel === t ? ' · 오늘' : sel === addDaysStr(t, 1) ? ' · 내일' : sel === addDaysStr(t, -1) ? ' · 어제' : '');
    const selEvents = eventsOnDate(sel);
    const selHol = holidayShort(sel);
    const holBadge = selHol
      ? '<div class="agenda-holiday" role="note"><span class="agenda-holiday-flag" aria-hidden="true">🎌</span><span>공휴일 · ' + esc(holidayNote(sel)) + '</span></div>'
      : '';
    dom.agendaList.innerHTML = holBadge + (selEvents.length
      ? selEvents.map(eventCardHTML).join('')
      : '<div class="empty small"><div class="empty-emoji" aria-hidden="true">🌤️</div><div class="empty-title">이 날은 아직 일정이 없어요</div><div class="empty-desc">‘＋ 일정’으로 첫 일정을 추가해 보세요.</div></div>');

    const upcoming = state.events
      .filter(e => e.date >= t)
      .slice()
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || '').localeCompare(String(b.time || '')))
      .slice(0, 5);
    dom.upcomingList.innerHTML = upcoming.length
      ? upcoming.map(e => {
          const d = fromDateStr(e.date);
          const a = memberOf(e.author_id);
          const sub = relativeDayLabel(e.date) + (e.time ? ' · ' + fmtTime12(e.time) : '');
          return '<button type="button" class="up-row" data-action="goto-date" data-date="' + e.date + '">' +
            '<span class="up-date"><strong>' + d.getDate() + '</strong><span>' + WEEKDAYS[d.getDay()] + '</span></span>' +
            '<span class="up-main"><span class="up-title">' + esc(e.title) + '</span><span class="up-sub">' + esc(sub) + '</span></span>' +
            '<span class="up-emoji" style="background:' + hexToRgba(a.color, 0.18) + '" title="' + escAttr(a.name) + '">' + esc(a.emoji) + '</span>' +
          '</button>';
        }).join('')
      : '<div class="empty small"><div class="empty-emoji" aria-hidden="true">🍃</div><div class="empty-desc">다가오는 일정이 없어요.</div></div>';
  }

  function eventCardHTML(e) {
    const a = memberOf(e.author_id);
    const tp = fmtTimeParts(e.time);
    return '<div class="event-card" style="border-left-color:' + escAttr(a.color) + '">' +
      '<div class="event-time">' + (e.time ? '<span>' + tp.ampm + '</span><strong>' + tp.hhmm + '</strong>' : '<strong>종일</strong>') + '</div>' +
      '<div class="event-main">' +
        '<div class="event-title">' + esc(e.title) + '</div>' +
        (e.memo ? '<div class="event-memo">' + esc(e.memo) + '</div>' : '') +
        '<div class="event-meta"><span class="chip-author" style="background:' + hexToRgba(a.color, 0.15) + ';color:' + darken(a.color, 0.28) + '">' + esc(a.emoji) + ' ' + esc(a.name) + '</span></div>' +
      '</div>' +
      '<div class="event-actions">' +
        '<button type="button" class="mini-btn" data-action="edit-event" data-id="' + escAttr(e.id) + '" aria-label="일정 수정">✏️</button>' +
        '<button type="button" class="mini-btn" data-action="delete-event" data-id="' + escAttr(e.id) + '" aria-label="일정 삭제">🗑️</button>' +
      '</div>' +
    '</div>';
  }

  function shiftCalMonth(delta) {
    const y = ui.calMonth.getFullYear(), m = ui.calMonth.getMonth() + delta;
    const nm = new Date(y, m, 1);
    ui.calMonth = nm;
    const td = fromDateStr(todayStr());
    if (td.getFullYear() === nm.getFullYear() && td.getMonth() === nm.getMonth()) ui.selectedDate = todayStr();
    else ui.selectedDate = toDateStr(nm);
    renderAll();
  }

  /* -------------------------------------------------------------------
     여러 날·반복 일정 등록 (스키마 변경 없이 날짜별 행을 한 번에 INSERT)
     · 기존 달력·상세 보기·하루만 수정/삭제는 그대로 동작해요.
     ------------------------------------------------------------------- */
  const EVENT_REPEAT_MAX = 62;   // 한 번에 최대 약 2개월(62일)
  const EVENT_REPEAT_MODES = [
    { id: 'once', label: '하루만' },
    { id: 'daily', label: '매일' },
    { id: 'weekday', label: '평일(월~금)' },
    { id: 'custom', label: '요일 직접 선택' }
  ];
  function eventDateDot(ds) { return String(ds || '').replace(/-/g, '.'); }
  function buildRepeatDates(mode, start, end, days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '')) return { dates: [], error: '날짜를 골라 주세요.' };
    if (mode === 'once') return { dates: [start], error: '' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end || '')) return { dates: [], error: '종료일을 골라 주세요.' };
    if (end < start) return { dates: [], error: '종료일은 시작일보다 빠를 수 없어요.' };
    const d0 = fromDateStr(start), d1 = fromDateStr(end);
    const span = Math.round((d1.getTime() - d0.getTime()) / 86400000) + 1;
    if (span > 3660) return { dates: [], error: '기간이 너무 길어요. 종료일을 다시 확인해 주세요.' };
    const daySet = {};
    (days || []).forEach(x => { daySet[Number(x)] = true; });
    if (mode === 'custom' && !(days || []).length) return { dates: [], error: '반복할 요일을 하나 이상 골라 주세요.' };
    const dates = [];
    for (let i = 0; i < span; i++) {
      const d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i);
      const dow = d.getDay();
      const ok = mode === 'daily' ? true : mode === 'weekday' ? (dow >= 1 && dow <= 5) : !!daySet[dow];
      if (ok) dates.push(toDateStr(d));
    }
    if (!dates.length) return { dates: [], error: '선택한 조건에 맞는 날짜가 없어요.' };
    if (dates.length > EVENT_REPEAT_MAX) return { dates: dates, error: '한 번에 최대 ' + EVENT_REPEAT_MAX + '일까지만 등록할 수 있어요. (지금 ' + dates.length + '일)' };
    return { dates: dates, error: '' };
  }
  function eventRepeatPreview(mode, start, end, days) {
    if (mode === 'once') return '';
    const res = buildRepeatDates(mode, start, end, days);
    if (res.error) return '<span class="ev-preview-warn">⚠️ ' + esc(res.error) + '</span>';
    const ds = res.dates;
    const range = ds.length > 1 ? eventDateDot(ds[0]) + ' ~ ' + eventDateDot(ds[ds.length - 1]) : eventDateDot(ds[0]);
    return '📅 총 ' + ds.length + '일 등록돼요 (' + esc(range) + ')';
  }

  function openEventModal(ev) {
    const isEdit = !!ev;
    const cur = getCurrentMember();
    const initDate = ev ? ev.date : ((ui.selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(ui.selectedDate)) ? ui.selectedDate : todayStr());
    const e = ev || { title: '', date: initDate, time: '', memo: '', author_id: cur ? cur.id : '' };
    const memberChips = memberChipOptionsHTML('author_id', e.author_id, false);
    // 새 일정에서만 쓰는 반복 상태 (수정 모달은 기존 1건 수정 그대로)
    const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : todayStr();
    const repeat = {
      mode: 'once',
      days: [fromDateStr(safeStart).getDay()],
      daysTouched: false,
      endTouched: false
    };
    const defaultEnd = addDaysStr(safeStart, 13);   // 기본: 시작일부터 2주(14일)
    const repeatHTML = isEdit ? '' :
      '<div class="field ev-repeat-field">' +
        '<span class="field-label">반복 / 여러 날 등록</span>' +
        '<div class="ev-repeat-seg" role="group" aria-label="반복 방식">' +
          EVENT_REPEAT_MODES.map(m => '<button type="button" class="ev-seg-btn' + (m.id === 'once' ? ' active' : '') + '" data-repeat-mode="' + m.id + '" aria-pressed="' + (m.id === 'once' ? 'true' : 'false') + '">' + esc(m.label) + '</button>').join('') +
        '</div>' +
        '<div class="ev-repeat-extra" hidden>' +
          '<label class="field"><span class="field-label">종료일</span><input class="input" name="end_date" type="date" value="' + escAttr(defaultEnd) + '"></label>' +
          '<div class="ev-weekday-row" role="group" aria-label="반복할 요일" hidden>' +
            WEEKDAYS.map((w, i) => '<button type="button" class="ev-day-btn' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '" data-repeat-day="' + i + '" aria-pressed="false" aria-label="' + w + '요일">' + w + '</button>').join('') +
          '</div>' +
        '</div>' +
        '<div class="ev-repeat-preview" aria-live="polite" hidden></div>' +
      '</div>';
    openFormModal({
      title: isEdit ? '✏️ 일정 수정' : '📅 새 일정 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<label class="field"><span class="field-label">일정 이름</span><input class="input" name="title" type="text" maxlength="60" required placeholder="예: 셋째 유치원 발표회" value="' + escAttr(e.title) + '"></label>' +
        '<div class="input-row">' +
          '<label class="field"><span class="field-label ev-date-label">날짜</span><input class="input" name="date" type="date" required value="' + escAttr(e.date) + '"></label>' +
          '<label class="field"><span class="field-label">시간 (선택)</span><input class="input" name="time" type="time" value="' + escAttr(e.time || '') + '"></label>' +
        '</div>' +
        repeatHTML +
        '<label class="field"><span class="field-label">메모 (선택)</span><textarea class="input" name="memo" maxlength="200" rows="2" placeholder="준비물, 장소, 픽업 등">' + esc(e.memo || '') + '</textarea></label>' +
        '<div class="field"><span class="field-label">작성자</span><div class="chip-options">' + memberChips + '</div></div>',
      onMount: (form) => {
        if (isEdit) return;
        const dateInput = form.querySelector('input[name="date"]');
        const endInput = form.querySelector('input[name="end_date"]');
        const extra = form.querySelector('.ev-repeat-extra');
        const segBtns = $$('.ev-seg-btn', form);
        const weekdayRow = form.querySelector('.ev-weekday-row');
        const dayBtns = $$('.ev-day-btn', form);
        const preview = form.querySelector('.ev-repeat-preview');
        const dateLabel = form.querySelector('.ev-date-label');
        const refresh = () => {
          const mode = repeat.mode;
          const start = dateInput ? dateInput.value : '';
          const end = endInput ? endInput.value : '';
          extra.hidden = mode === 'once';
          if (dateLabel) dateLabel.textContent = mode === 'once' ? '날짜' : '시작일';
          weekdayRow.hidden = mode !== 'custom';
          segBtns.forEach(b => { const on = b.dataset.repeatMode === mode; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
          dayBtns.forEach(b => { const on = repeat.days.indexOf(Number(b.dataset.repeatDay)) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
          preview.hidden = mode === 'once';
          preview.innerHTML = mode === 'once' ? '' : eventRepeatPreview(mode, start, end, repeat.days);
        };
        segBtns.forEach(b => b.addEventListener('click', () => {
          repeat.mode = b.dataset.repeatMode;
          if (repeat.mode === 'custom' && !repeat.daysTouched) {
            const s = dateInput ? dateInput.value : '';
            repeat.days = /^\d{4}-\d{2}-\d{2}$/.test(s) ? [fromDateStr(s).getDay()] : [];
          }
          refresh();
        }));
        dayBtns.forEach(b => b.addEventListener('click', () => {
          const dow = Number(b.dataset.repeatDay);
          repeat.daysTouched = true;
          const idx = repeat.days.indexOf(dow);
          if (idx >= 0) repeat.days.splice(idx, 1); else repeat.days.push(dow);
          refresh();
        }));
        const onStartChange = () => {
          const s = dateInput ? dateInput.value : '';
          if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            if (!repeat.endTouched && endInput) endInput.value = addDaysStr(s, 13);   // 종료일을 직접 안 바꿨으면 2주간 유지
            if (repeat.mode === 'custom' && !repeat.daysTouched) repeat.days = [fromDateStr(s).getDay()];
          }
          refresh();
        };
        if (dateInput) { dateInput.addEventListener('input', onStartChange); dateInput.addEventListener('change', onStartChange); }
        if (endInput) {
          const onEnd = () => { repeat.endTouched = true; refresh(); };
          endInput.addEventListener('input', onEnd); endInput.addEventListener('change', onEnd);
        }
        refresh();
      },
      onSubmit: async (fd) => {
        const title = String(fd.get('title') || '').trim();
        const date = String(fd.get('date') || '').trim();
        if (!title) { toast('일정 이름을 입력해 주세요.'); return false; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('날짜를 골라 주세요.'); return false; }
        const base = {
          title: title.slice(0, 60),
          time: String(fd.get('time') || '').trim().slice(0, 5),
          memo: String(fd.get('memo') || '').trim().slice(0, 200),
          author_id: String(fd.get('author_id') || '') || null
        };
        if (isEdit) {
          await adapter.update('events', e.id, Object.assign({ date: date }, base));
          const dObj = fromDateStr(date);
          ui.selectedDate = date;
          ui.calMonth = new Date(dObj.getFullYear(), dObj.getMonth(), 1);
          renderAll();
          toast('일정을 수정했어요.', 'success');
          return;
        }
        let dates = [date];
        if (repeat.mode !== 'once') {
          const res = buildRepeatDates(repeat.mode, date, String(fd.get('end_date') || '').trim(), repeat.days);
          if (res.error) { toast(res.error, 'error'); return false; }
          dates = res.dates;
        }
        if (dates.length === 1) {
          await adapter.insert('events', Object.assign({ created_at: nowISO() }, base, { date: dates[0] }));
        } else {
          const rows = dates.map(d => Object.assign({ created_at: nowISO() }, base, { date: d }));
          if (typeof adapter.insertMany === 'function') await adapter.insertMany('events', rows);
          else { for (const r of rows) await adapter.insert('events', r); }
        }
        const dObj = fromDateStr(date);
        ui.selectedDate = date;
        ui.calMonth = new Date(dObj.getFullYear(), dObj.getMonth(), 1);
        renderAll();
        toast(dates.length > 1 ? '✅ ' + dates.length + '일 일정이 한 번에 등록됐어요!' : '일정을 추가했어요! 📅', 'success');
      }
    });
  }

  async function deleteEvent(id) {
    const ok = await uiConfirm({ title: '일정 삭제', message: '이 일정을 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('events', id);
    renderAll();
    toast('일정을 삭제했어요.');
  }

  /* ===================================================================
     11. 렌더링 — 식당 투표
     =================================================================== */
  function renderPolls() {
    const open = state.restaurant_polls.filter(p => p.status !== 'closed')
      .slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const closed = state.restaurant_polls.filter(p => p.status === 'closed')
      .slice().sort((a, b) => String(b.closed_at || b.created_at || '').localeCompare(String(a.closed_at || a.created_at || '')));

    let html = '';
    open.forEach(p => { html += openPollHTML(p); });
    if (!open.length) {
      html += emptyState('🍽️', '진행 중인 식당 투표가 없어요', '오늘 뭐 먹을지 가족과 같이 정해 보세요!', '<button type="button" class="btn btn-primary" data-action="new-poll">＋ 새 투표 만들기</button>');
    }
    if (closed.length) {
      html += '<h3 class="section-title">🗂️ 마감된 투표 <span class="muted">' + closed.length + '</span></h3>';
      closed.forEach(p => { html += closedPollHTML(p); });
    }
    dom.pollsList.innerHTML = html;
  }

  function optionRowHTML(poll, o, info) {
    const myVoteOptionId = info.myVoteOptionId;
    const isMyVote = !!myVoteOptionId && myVoteOptionId === o.id;
    const voters = info.votes.filter(v => v.option_id === o.id);
    const pct = info.count > 0 ? Math.max(5, Math.round((info.count / Math.max(1, info.total)) * 100)) : 0;
    let rankHtml;
    if (info.isWinner) rankHtml = '🏆';
    else if (info.count > 0 && info.rank === 1) rankHtml = '🥇';
    else if (info.count > 0 && info.rank === 2) rankHtml = '🥈';
    else if (info.count > 0 && info.rank === 3) rankHtml = '🥉';
    else rankHtml = String(info.rank);

    const link = safeUrl(o.link);
    const votersHtml = voters.length
      ? voters.map(v => {
          const m = memberOf(v.voter_id);
          return '<span class="voter-avatar" style="background:' + hexToRgba(m.color, 0.22) + '" title="' + escAttr(m.name) + '">' + esc(m.emoji) + '</span>';
        }).join('')
      : '<span class="no-votes">아직 표 없음</span>';

    return '<div class="option-row' + (isMyVote ? ' voted' : '') + (info.isWinner ? ' winner' : '') + '" data-option="' + escAttr(o.id) + '">' +
      '<div class="option-top">' +
        '<span class="option-rank" aria-hidden="true">' + rankHtml + '</span>' +
        '<div class="option-info">' +
          '<div class="option-name">' + esc(o.name) +
            (isMyVote ? ' <span class="my-vote-tag">내 선택 ✓</span>' : '') +
            (info.isWinner ? ' <span class="win-tag">🏆 당첨</span>' : '') +
          '</div>' +
          (o.menu ? '<div class="option-menu">🍽️ ' + esc(o.menu) + '</div>' : '') +
          (o.memo ? '<div class="option-memo">' + esc(o.memo) + '</div>' : '') +
          (link ? '<a class="option-link" href="' + escAttr(link) + '" target="_blank" rel="noopener noreferrer">🔗 메뉴·가게 보기</a>' : '') +
        '</div>' +
        '<div class="option-right">' +
          '<div class="option-count"><strong>' + info.count + '</strong><span>표</span></div>' +
          (info.isOpen
            ? '<button type="button" class="vote-btn' + (isMyVote ? ' is-voted' : '') + '" data-action="vote" data-poll="' + escAttr(poll.id) + '" data-option="' + escAttr(o.id) + '"' + (isMyVote ? ' aria-pressed="true"' : '') + '>' + (isMyVote ? '✓ 투표함' : '투표') + '</button>'
            : '') +
        '</div>' +
      '</div>' +
      '<div class="option-bar"><span style="width:' + pct + '%"></span></div>' +
      '<div class="option-foot">' +
        '<div class="option-voters">' + votersHtml + '</div>' +
        '<div class="option-tools">' +
          '<button type="button" class="mini-btn" data-action="edit-option" data-id="' + escAttr(o.id) + '" aria-label="후보 수정" title="후보 수정">✏️</button>' +
          '<button type="button" class="mini-btn" data-action="delete-option" data-id="' + escAttr(o.id) + '" aria-label="후보 삭제" title="후보 삭제">🗑️</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function openPollHTML(p) {
    const st = pollStats(p.id);
    const me = settings.currentMemberId;
    const myVote = st.votes.find(v => v.voter_id === me);
    const sorted = st.opts.slice().sort((a, b) => (st.counts[b.id] - st.counts[a.id]) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
    const votedIds = new Set(st.votes.map(v => v.voter_id));
    const notVoted = state.family_members.filter(m => !votedIds.has(m.id));
    const info = { votes: st.votes, total: st.total, myVoteOptionId: myVote ? myVote.option_id : null, isOpen: true };
    const optionsHtml = sorted.length
      ? sorted.map((o, i) => optionRowHTML(p, o, Object.assign({ rank: i + 1, count: st.counts[o.id] || 0, isWinner: false }, info))).join('')
      : '<div class="empty small"><div class="empty-desc">아직 후보가 없어요. 아래 ‘＋ 후보 식당 추가’를 눌러 보세요!</div></div>';

    return '<article class="card poll-card" data-poll="' + escAttr(p.id) + '">' +
      '<div class="poll-head">' +
        '<div class="poll-head-main">' +
          '<h3 class="poll-title">' + esc(p.title) + '</h3>' +
          '<p class="poll-sub"><span class="live-dot" aria-hidden="true"></span> 투표 중 · ' + st.total + '표 · ' + votedIds.size + '/' + state.family_members.length + '명 참여</p>' +
        '</div>' +
        '<button type="button" class="mini-btn" data-action="poll-menu" data-id="' + escAttr(p.id) + '" aria-label="투표 관리" title="투표 관리">⋯</button>' +
      '</div>' +
      '<div class="poll-options">' + optionsHtml + '</div>' +
      '<button type="button" class="btn btn-ghost btn-block btn-add-option" data-action="add-option" data-poll="' + escAttr(p.id) + '">＋ 후보 식당 추가</button>' +
      (notVoted.length
        ? '<div class="poll-wait"><span>아직 투표 전:</span>' + notVoted.map(m => '<span class="mini-member" style="background:' + hexToRgba(m.color, 0.15) + ';color:' + darken(m.color, 0.25) + '">' + esc(m.emoji) + ' ' + esc(m.name) + '</span>').join('') + '</div>'
        : '<div class="poll-wait done">🎉 가족 모두 투표했어요!</div>') +
      '<div class="poll-actions">' +
        '<button type="button" class="btn btn-primary btn-block" data-action="close-poll" data-id="' + escAttr(p.id) + '">🏁 투표 마감하고 당첨 정하기</button>' +
      '</div>' +
    '</article>';
  }

  function closedPollHTML(p) {
    const w = pollWinnerInfo(p.id);
    const st = w.st;
    const me = settings.currentMemberId;
    const myVote = st.votes.find(v => v.voter_id === me);
    const sorted = st.opts.slice().sort((a, b) => (st.counts[b.id] - st.counts[a.id]) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
    let winnerText;
    if (w.winners.length > 1) winnerText = '🤝 공동 당첨: ' + w.winners.map(o => o.name).join(' · ') + ' (' + w.max + '표)';
    else if (w.winners.length === 1) winnerText = '🏆 당첨: ' + w.winners[0].name + ' (' + w.max + '표)';
    else winnerText = '아무도 투표하지 않았어요';
    const info = { votes: st.votes, total: st.total, myVoteOptionId: myVote ? myVote.option_id : null, isOpen: false };
    const optionsHtml = sorted.map((o, i) => optionRowHTML(p, o, Object.assign({ rank: i + 1, count: st.counts[o.id] || 0, isWinner: w.winners.some(x => x.id === o.id) }, info))).join('');

    return '<details class="card poll-card poll-closed">' +
      '<summary class="poll-closed-summary">' +
        '<div class="poll-closed-main">' +
          '<h3 class="poll-title">' + esc(p.title) + '</h3>' +
          '<p class="poll-sub">' + esc(winnerText) + ' · ' + st.total + '표 · ' + esc(fmtDateShort(p.closed_at || p.created_at)) + ' 마감</p>' +
        '</div>' +
        '<span class="details-caret" aria-hidden="true">▾</span>' +
      '</summary>' +
      '<div class="poll-closed-body">' +
        '<div class="poll-options">' + optionsHtml + '</div>' +
        '<div class="poll-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="reopen-poll" data-id="' + escAttr(p.id) + '">↩️ 다시 열기</button>' +
          '<button type="button" class="btn btn-ghost danger" data-action="delete-poll" data-id="' + escAttr(p.id) + '">🗑️ 투표 삭제</button>' +
        '</div>' +
      '</div>' +
    '</details>';
  }

  function openPollModal() {
    openFormModal({
      title: '🍽️ 새 식당 투표 만들기',
      submitLabel: '투표 만들기',
      fieldsHTML:
        '<label class="field"><span class="field-label">투표 제목</span><input class="input" name="title" type="text" maxlength="50" required value="오늘 저녁 메뉴 뭐 먹지?"></label>' +
        '<label class="field"><span class="field-label">첫 번째 후보 식당</span><input class="input" name="optName" type="text" maxlength="40" required placeholder="예: 피자" autocomplete="off"></label>' +
        '<div class="input-row">' +
          '<label class="field"><span class="field-label">대표 메뉴 (선택)</span><input class="input" name="optMenu" type="text" maxlength="60" placeholder="예: 페퍼로니 피자"></label>' +
          '<label class="field"><span class="field-label">링크 (선택)</span><input class="input" name="optLink" type="text" maxlength="300" placeholder="지도·메뉴 링크 붙여넣기" inputmode="url"></label>' +
        '</div>' +
        '<label class="field"><span class="field-label">메모 (선택)</span><input class="input" name="optMemo" type="text" maxlength="80" placeholder="예: 셋째가 제일 좋아해요"></label>' +
        '<p class="hint small">후보는 만든 뒤에도 ‘＋ 후보 식당 추가’로 더 넣을 수 있어요.</p>',
      onSubmit: async (fd) => {
        const title = String(fd.get('title') || '').trim();
        const optName = String(fd.get('optName') || '').trim();
        if (!title) { toast('투표 제목을 입력해 주세요.'); return false; }
        if (!optName) { toast('첫 번째 후보 식당 이름을 입력해 주세요.'); return false; }
        const linkRaw = String(fd.get('optLink') || '').trim();
        const pollRow = await adapter.insert('restaurant_polls', { title: title.slice(0, 50), status: 'open', winner_option_id: null, closed_at: null, created_at: nowISO() });
        await adapter.insert('poll_options', {
          poll_id: pollRow.id, name: optName.slice(0, 40),
          menu: String(fd.get('optMenu') || '').trim().slice(0, 60),
          memo: String(fd.get('optMemo') || '').trim().slice(0, 80),
          link: linkRaw ? normalizeUrlInput(linkRaw) : '',
          created_at: nowISO()
        });
        sendFamilyPush('poll', '🍽️ 새 식당 투표가 열렸어요', title + ' · 첫 후보: ' + optName, './index.html');
        renderAll();
        toast('투표를 만들었어요! 가족에게 알려 주세요 🗳️', 'success');
      }
    });
  }

  function openOptionModal(pollId, option) {
    const isEdit = !!option;
    const o = option || { poll_id: pollId, name: '', menu: '', memo: '', link: '' };
    openFormModal({
      title: isEdit ? '✏️ 후보 수정' : '＋ 후보 식당 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<label class="field"><span class="field-label">가게·메뉴 이름</span><input class="input" name="name" type="text" maxlength="40" required placeholder="예: 동네 김밥집" value="' + escAttr(o.name) + '"></label>' +
        '<label class="field"><span class="field-label">대표 메뉴 (선택)</span><input class="input" name="menu" type="text" maxlength="60" placeholder="예: 참치김밥 + 라면" value="' + escAttr(o.menu || '') + '"></label>' +
        '<label class="field"><span class="field-label">메모 (선택)</span><input class="input" name="memo" type="text" maxlength="80" placeholder="예: 빨리 먹기 좋아요" value="' + escAttr(o.memo || '') + '"></label>' +
        '<label class="field"><span class="field-label">링크 (선택)</span><input class="input" name="link" type="text" maxlength="300" placeholder="지도·메뉴 링크" inputmode="url" value="' + escAttr(o.link || '') + '"></label>',
      onSubmit: async (fd) => {
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('이름을 입력해 주세요.'); return false; }
        const linkRaw = String(fd.get('link') || '').trim();
        const row = {
          name: name.slice(0, 40),
          menu: String(fd.get('menu') || '').trim().slice(0, 60),
          memo: String(fd.get('memo') || '').trim().slice(0, 80),
          link: linkRaw ? normalizeUrlInput(linkRaw) : ''
        };
        if (isEdit) await adapter.update('poll_options', o.id, row);
        else await adapter.insert('poll_options', Object.assign({ poll_id: pollId, created_at: nowISO() }, row));
        renderAll();
        toast(isEdit ? '후보를 수정했어요.' : '후보를 추가했어요! 🍽️', 'success');
      }
    });
  }

  function openPollTitleModal(poll) {
    openFormModal({
      title: '✏️ 투표 제목 바꾸기',
      submitLabel: '저장',
      fieldsHTML: '<label class="field"><span class="field-label">투표 제목</span><input class="input" name="title" type="text" maxlength="50" required value="' + escAttr(poll.title) + '"></label>',
      onSubmit: async (fd) => {
        const title = String(fd.get('title') || '').trim();
        if (!title) { toast('제목을 입력해 주세요.'); return false; }
        await adapter.update('restaurant_polls', poll.id, { title: title.slice(0, 50) });
        renderAll();
        toast('제목을 바꿨어요.');
      }
    });
  }

  function openPollMenu(pollId) {
    const p = state.restaurant_polls.find(x => x.id === pollId);
    if (!p) return;
    if (p.status === 'closed') return;
    uiActions('투표 관리', [
      { emoji: '✏️', label: '제목 바꾸기', onSelect: () => openPollTitleModal(p) },
      { emoji: '➕', label: '후보 추가', onSelect: () => openOptionModal(p.id, null) },
      { emoji: '🏁', label: '투표 마감', onSelect: () => closePoll(p.id) },
      { emoji: '🗑️', label: '투표 삭제', danger: true, onSelect: () => deletePoll(p.id) }
    ]);
  }

  async function votePoll(pollId, optionId) {
    const poll = state.restaurant_polls.find(x => x.id === pollId);
    if (!poll || poll.status === 'closed') return;
    const me = settings.currentMemberId;
    if (!me) { openMemberPicker(); return; }
    const option = state.poll_options.find(o => o.id === optionId);
    if (!option) return;
    const existing = state.poll_votes.find(v => v.poll_id === pollId && v.voter_id === me);
    if (existing && existing.option_id === optionId) {
      toast('이미 이 곳에 투표했어요! 다른 곳을 누르면 바꿀 수 있어요.');
      return;
    }
    if (existing) await adapter.update('poll_votes', existing.id, { option_id: optionId });
    else await adapter.insert('poll_votes', { poll_id: pollId, option_id: optionId, voter_id: me, created_at: nowISO() });
    renderAll();
    toast('🗳️ 「' + option.name + '」에 투표했어요!', 'success');
  }

  async function closePoll(pollId) {
    const p = state.restaurant_polls.find(x => x.id === pollId);
    if (!p || p.status === 'closed') return;
    const w = pollWinnerInfo(pollId);
    const ok = await uiConfirm({
      title: '🏁 투표 마감',
      message: w.st.total
        ? '투표를 마감하고 당첨을 정할까요?\n지금까지 ' + w.st.total + '표가 모였어요. 마감 후에도 다시 열 수 있어요.'
        : '아직 아무도 투표하지 않았어요.\n그래도 마감할까요? (마감 후 다시 열 수 있어요)',
      confirmText: '마감하기'
    });
    if (!ok) return;
    const singleWinner = w.winners.length === 1 ? w.winners[0].id : null;
    await adapter.update('restaurant_polls', pollId, { status: 'closed', winner_option_id: singleWinner, closed_at: nowISO() });
    renderAll();
    showWinnerSheet(pollId);
  }

  function showWinnerSheet(pollId) {
    const p = state.restaurant_polls.find(x => x.id === pollId);
    if (!p) return;
    const w = pollWinnerInfo(pollId);
    let body;
    if (w.winners.length) {
      body = '<div class="winner-sheet">' +
        '<div class="winner-emoji" aria-hidden="true">' + (w.winners.length > 1 ? '🤝' : '🏆') + '</div>' +
        '<div class="winner-label">' + (w.winners.length > 1 ? '공동 당첨!' : '오늘의 당첨!') + '</div>' +
        '<div class="winner-name">' + esc(w.winners.map(o => o.name).join(' · ')) + '</div>' +
        '<div class="winner-votes">' + w.max + '표 · 전체 ' + w.st.total + '표</div>' +
        '<div class="winner-options">' + w.winners.map(o =>
          '<div class="winner-opt">' + (o.menu ? '🍽️ ' + esc(o.menu) : '') + (o.memo ? '<div class="winner-opt-memo">' + esc(o.memo) + '</div>' : '') + '</div>').join('') + '</div>' +
        '<button type="button" class="btn btn-primary btn-block" data-action="close-sheet">좋아, 맛있게 먹자! 🎉</button>' +
      '</div>';
    } else {
      body = '<div class="winner-sheet">' +
        '<div class="winner-emoji" aria-hidden="true">🥲</div>' +
        '<div class="winner-label">아직 표가 없어요</div>' +
        '<p class="confirm-msg">아무도 투표하지 않아서 당첨을 정하지 못했어요.\n다시 열어 가족과 함께 투표해 보세요!</p>' +
        '<button type="button" class="btn btn-primary btn-block" data-action="close-sheet">확인</button>' +
      '</div>';
    }
    openSheet({ title: '🏁 투표 결과', className: 'winner-wrap', body: body });
  }

  async function reopenPoll(pollId) {
    await adapter.update('restaurant_polls', pollId, { status: 'open', winner_option_id: null, closed_at: null });
    renderAll();
    toast('↩️ 투표를 다시 열었어요!', 'success');
  }

  async function deletePoll(pollId) {
    const ok = await uiConfirm({ title: '투표 삭제', message: '이 투표를 삭제할까요?\n후보와 투표 기록도 함께 사라져요.', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.deleteWhere('poll_votes', { poll_id: pollId });
    await adapter.deleteWhere('poll_options', { poll_id: pollId });
    await adapter.remove('restaurant_polls', pollId);
    renderAll();
    toast('투표를 삭제했어요.');
  }

  async function deleteOption(optionId) {
    const o = state.poll_options.find(x => x.id === optionId);
    if (!o) return;
    const ok = await uiConfirm({ title: '후보 삭제', message: '「' + o.name + '」 후보를 삭제할까요?\n이 후보에 들어간 표도 함께 사라져요.', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.deleteWhere('poll_votes', { option_id: optionId });
    await adapter.remove('poll_options', optionId);
    renderAll();
    toast('후보를 삭제했어요.');
  }

  /* ===================================================================
     12. 렌더링 — 오늘 할 일
     =================================================================== */
  function renderChores() {
    const ds = ui.choreDate || todayStr();
    const t = todayStr();
    const isToday = ds === t;
    dom.choreDateLabel.textContent = fmtKoreanDate(ds) + (isToday ? ' · 오늘' : ds === addDaysStr(t, 1) ? ' · 내일' : ds === addDaysStr(t, -1) ? ' · 어제' : '');
    dom.choreTodayBtn.hidden = isToday;

    const list = state.chores.filter(c => c.due_date === ds);
    const doneCount = list.filter(c => c.done).length;
    const pct = list.length ? Math.round((doneCount / list.length) * 100) : 0;
    const allDone = list.length > 0 && doneCount === list.length;
    const isEmpty = list.length === 0;

    dom.choreSummary.innerHTML =
      '<div class="chore-summary-top">' +
        '<div>' +
          '<div class="chore-summary-title">' + (isEmpty ? '오늘 할 일을 정해 보세요!' : allDone ? '🎉 모두 끝났어요! 최고예요!' : '할 일을 하나씩 해결해요 💪') + '</div>' +
          '<div class="chore-summary-sub">' + (isEmpty ? '아직 할 일이 없어요' : list.length + '개 중 ' + doneCount + '개 완료') + '</div>' +
        '</div>' +
        '<div class="chore-pct">' + pct + '%</div>' +
      '</div>' +
      '<div class="progress"><span style="width:' + pct + '%"></span></div>' +
      '<button type="button" class="btn btn-random btn-block" data-action="random-chores"' + (ui.rouletteActive ? ' disabled' : '') + '>' +
        (ui.rouletteActive ? '🎲 담당자를 뽑는 중…' : '🎲 오늘 담당자 랜덤 뽑기') +
      '</button>' +
      '<p class="chore-random-hint">남은 할 일에 담당자를 골고루 랜덤으로 다시 정해요!</p>';

    const sorted = list.slice().sort((a, b) => (Number(!!a.done) - Number(!!b.done)) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
    dom.choreList.innerHTML = sorted.length
      ? sorted.map(choreCardHTML).join('')
      : emptyState('🧺', '이 날의 할 일이 없어요', '가족이 함께 할 일을 추가해 보세요!', '<button type="button" class="btn btn-primary" data-action="add-chore">＋ 할 일 추가</button>');
  }

  function choreCardHTML(c) {
    const preview = (ui.rouletteActive && ui.roulette[c.id]) ? memberOf(ui.roulette[c.id]) : null;
    const a = preview || memberOf(c.assignee_id);
    const hasAssignee = preview ? true : !!c.assignee_id;
    const shuffling = !!(ui.rouletteActive && ui.roulette[c.id]);
    const chipStyle = hasAssignee ? 'background:' + hexToRgba(a.color, 0.16) + ';color:' + darken(a.color, 0.28) : '';
    return '<div class="chore-card' + (c.done ? ' done' : '') + (shuffling ? ' shuffling' : '') + '" data-id="' + escAttr(c.id) + '">' +
      '<button type="button" class="check-btn" data-action="toggle-chore" data-id="' + escAttr(c.id) + '" aria-label="' + (c.done ? '완료 취소' : '완료 체크') + '" aria-pressed="' + (c.done ? 'true' : 'false') + '">' + (c.done ? '✓' : '') + '</button>' +
      '<div class="chore-main">' +
        '<div class="chore-title">' + esc(c.title) + '</div>' +
        '<button type="button" class="assignee-chip' + (hasAssignee ? '' : ' unassigned') + '" data-action="pick-assignee" data-id="' + escAttr(c.id) + '" style="' + chipStyle + '" aria-label="담당자 바꾸기">' +
          (hasAssignee ? '<span class="avatar xs" style="background:' + hexToRgba(a.color, 0.25) + '">' + esc(a.emoji) + '</span><span>' + esc(a.name) + '</span>' : '＋ 담당자 정하기') +
        '</button>' +
      '</div>' +
      '<button type="button" class="mini-btn" data-action="edit-chore" data-id="' + escAttr(c.id) + '" aria-label="할 일 수정" title="수정">✏️</button>' +
      '<button type="button" class="mini-btn" data-action="delete-chore" data-id="' + escAttr(c.id) + '" aria-label="할 일 삭제" title="삭제">🗑️</button>' +
    '</div>';
  }

  function openAssigneePicker(choreId) {
    const c = state.chores.find(x => x.id === choreId);
    if (!c) return;
    const body = '<div class="pick-list">' +
      state.family_members.map(m =>
        '<button type="button" class="pick-row' + (c.assignee_id === m.id ? ' active' : '') + '" data-pick="' + escAttr(m.id) + '" style="--mc:' + escAttr(m.color) + '">' +
          '<span class="avatar" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' +
          '<span class="pick-name">' + esc(m.name) + '</span>' +
          (c.assignee_id === m.id ? '<span class="pick-check" aria-hidden="true">✓</span>' : '') +
        '</button>').join('') +
      '<button type="button" class="pick-row unassigned' + (!c.assignee_id ? ' active' : '') + '" data-pick="">' +
        '<span class="avatar ghost">🙅</span><span class="pick-name">미정 (담당자 비우기)</span>' +
        (!c.assignee_id ? '<span class="pick-check" aria-hidden="true">✓</span>' : '') +
      '</button>' +
    '</div>';
    openSheet({
      title: '🧺 누가 할까요?',
      className: 'pick-sheet',
      body: '<p class="sheet-lead">「' + esc(c.title) + '」 담당자를 골라 주세요.</p>' + body,
      onMount(sheet) {
        $$('[data-pick]', sheet).forEach(btn => btn.addEventListener('click', () => {
          const id = btn.dataset.pick || null;
          closeOverlay();
          Promise.resolve()
            .then(() => adapter.update('chores', choreId, { assignee_id: id }))
            .then(() => {
              renderAll();
              if (id) {
                const m = memberOf(id);
                toast(m.emoji + ' ' + m.name + ' 담당으로 바꿨어요!', 'success');
              } else toast('담당자를 비웠어요.');
            })
            .catch(handleAsyncError);
        }));
      }
    });
  }

  function openChoreModal(chore) {
    const isEdit = !!chore;
    const c = chore || { title: '', assignee_id: null, due_date: ui.choreDate || todayStr() };
    openFormModal({
      title: isEdit ? '✏️ 할 일 수정' : '✅ 새 할 일 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<label class="field"><span class="field-label">할 일 내용</span><input class="input" name="title" type="text" maxlength="60" required placeholder="예: 설거지 하기" value="' + escAttr(c.title) + '"></label>' +
        '<label class="field"><span class="field-label">날짜</span><input class="input" name="due_date" type="date" required value="' + escAttr(c.due_date || todayStr()) + '"></label>' +
        '<div class="field"><span class="field-label">담당자 (나중에 정해도 돼요)</span><div class="chip-options">' + memberChipOptionsHTML('assignee_id', c.assignee_id, true, '미정') + '</div></div>',
      onSubmit: async (fd) => {
        const title = String(fd.get('title') || '').trim();
        const due = String(fd.get('due_date') || '').trim();
        if (!title) { toast('할 일 내용을 입력해 주세요.'); return false; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) { toast('날짜를 골라 주세요.'); return false; }
        const row = { title: title.slice(0, 60), due_date: due, assignee_id: String(fd.get('assignee_id') || '') || null };
        if (isEdit) await adapter.update('chores', c.id, row);
        else {
          await adapter.insert('chores', Object.assign({ done: false, created_at: nowISO() }, row));
          const who = row.assignee_id ? state.family_members.find(x => x.id === row.assignee_id) : null;
          sendFamilyPush('chore', '✅ 새 할 일이 추가됐어요', row.title + ' · ' + due + (who ? ' · ' + who.name : ''), './index.html');
        }
        ui.choreDate = due;
        renderAll();
        toast(isEdit ? '할 일을 수정했어요.' : '할 일을 추가했어요! ✅', 'success');
      }
    });
  }

  async function toggleChore(id) {
    const c = state.chores.find(x => x.id === id);
    if (!c) return;
    await adapter.update('chores', id, { done: !c.done });
    renderAll();
    if (!c.done) {
      const list = state.chores.filter(x => x.due_date === c.due_date);
      if (list.length && list.every(x => x.done)) toast('🎉 오늘 할 일 모두 끝! 정말 잘했어요!', 'success');
    }
  }

  async function deleteChore(id) {
    const ok = await uiConfirm({ title: '할 일 삭제', message: '이 할 일을 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('chores', id);
    renderAll();
    toast('할 일을 삭제했어요.');
  }

  async function randomAssignChores() {
    if (ui.rouletteActive) return;
    const ds = ui.choreDate || todayStr();
    const targets = state.chores.filter(c => c.due_date === ds && !c.done);
    if (!targets.length) { toast('🎉 오늘은 남은 할 일이 없어요!'); return; }
    if (!state.family_members.length) return;
    const shuffled = shuffle(state.family_members);
    const picks = targets.map((c, i) => shuffled[i % shuffled.length].id);

    ui.rouletteActive = true;
    ui.roulette = {};
    targets.forEach(t => { ui.roulette[t.id] = pickRandom(state.family_members).id; });
    renderChores();
    const timer = setInterval(() => {
      targets.forEach(t => { ui.roulette[t.id] = pickRandom(state.family_members).id; });
      renderChores();
    }, 90);
    await wait(1100);
    clearInterval(timer);
    ui.rouletteActive = false;
    ui.roulette = {};
    try {
      for (let i = 0; i < targets.length; i++) {
        await adapter.update('chores', targets[i].id, { assignee_id: picks[i] });
      }
      renderAll();
      toast('🎲 오늘 담당자를 랜덤으로 새로 뽑았어요!', 'success');
    } catch (err) {
      renderAll();
      handleAsyncError(err);
    }
  }

  /* ===================================================================
     13. 렌더링 — 게임 개발 보드
     =================================================================== */
  function renderGames() {
    const counts = { idea: 0, making: 0, test: 0, done: 0 };
    state.game_tasks.forEach(t => { if (counts[t.status] !== undefined) counts[t.status] += 1; });
    const total = state.game_tasks.length;
    const done = counts.done;
    dom.gamesSummary.innerHTML =
      '<div class="stat-tiles">' +
        '<div class="stat-tile"><span class="stat-num">' + total + '</span><span class="stat-label">전체 게임</span></div>' +
        '<div class="stat-tile done"><span class="stat-num">' + done + '</span><span class="stat-label">완성</span></div>' +
        '<div class="stat-tile prog"><span class="stat-num">' + (total - done) + '</span><span class="stat-label">진행 중</span></div>' +
      '</div>' +
      '<p class="games-breakdown">💡 아이디어 ' + counts.idea + ' · 🛠️ 만들기 ' + counts.making + ' · 🧪 테스트 ' + counts.test + ' · 🎉 완료 ' + counts.done + '</p>';

    dom.gamesBoard.innerHTML = STATUSES.map(st => {
      const tasks = state.game_tasks.filter(t => t.status === st.id)
        .slice().sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')));
      return '<section class="kcol" style="--sc:' + st.color + ';--sc-soft:' + hexToRgba(st.color, 0.1) + '">' +
        '<header class="kcol-head">' +
          '<span class="kcol-emoji" aria-hidden="true">' + st.emoji + '</span>' +
          '<h3>' + st.label + '</h3>' +
          '<span class="kcol-count">' + tasks.length + '</span>' +
        '</header>' +
        '<div class="kcol-body">' +
          tasks.map(t => taskCardHTML(t, st)).join('') +
          '<button type="button" class="kcol-add" data-action="add-game" data-status="' + st.id + '">＋ ' + st.label + ' 추가</button>' +
        '</div>' +
      '</section>';
    }).join('');
  }

  function taskCardHTML(t, st) {
    const a = memberOf(t.assignee_id);
    const hasA = !!t.assignee_id;
    const nextIdx = STATUSES.findIndex(s => s.id === t.status) + 1;
    const next = STATUSES[nextIdx];
    return '<article class="task-card" data-id="' + escAttr(t.id) + '">' +
      '<button type="button" class="task-open" data-action="edit-game" data-id="' + escAttr(t.id) + '">' +
        '<span class="task-title">' + esc(t.title) + '</span>' +
        (t.memo ? '<span class="task-memo">' + esc(t.memo) + '</span>' : '') +
      '</button>' +
      '<footer class="task-foot">' +
        '<span class="task-assignee' + (hasA ? '' : ' unassigned') + '"' + (hasA ? ' style="background:' + hexToRgba(a.color, 0.15) + ';color:' + darken(a.color, 0.28) + '"' : '') + '>' +
          (hasA ? esc(a.emoji) + ' ' + esc(a.name) : '담당자 없음') +
        '</span>' +
        (next
          ? '<button type="button" class="advance-btn" data-action="advance-game" data-id="' + escAttr(t.id) + '" style="background:' + hexToRgba(next.color, 0.16) + ';color:' + darken(next.color, 0.3) + '">' + next.emoji + ' ' + next.label + '로 →</button>'
          : '<span class="done-stamp">완성! 🎉</span>') +
      '</footer>' +
    '</article>';
  }

  function openGameModal(task, defaultStatus) {
    const isEdit = !!task;
    const cur = getCurrentMember();
    const g = task || { title: '', memo: '', assignee_id: cur ? cur.id : null, status: defaultStatus || 'idea' };
    const statusChips = STATUSES.map(s =>
      '<label class="chip-option"><input type="radio" name="status" value="' + s.id + '"' + (g.status === s.id ? ' checked' : '') + '>' +
      '<span class="chip-face" style="--mc:' + s.color + '">' + s.emoji + ' ' + s.label + '</span></label>').join('');
    openFormModal({
      title: isEdit ? '✏️ 게임 아이디어 수정' : '🎮 새 게임 아이디어',
      submitLabel: isEdit ? '저장' : '추가하기',
      extraHTML: isEdit ? '<button type="button" class="btn btn-ghost danger btn-block" data-action="delete-game" data-id="' + escAttr(task.id) + '">🗑️ 이 게임 아이디어 삭제</button>' : '',
      fieldsHTML:
        '<label class="field"><span class="field-label">게임 제목</span><input class="input" name="title" type="text" maxlength="50" required placeholder="예: 뱀 게임 만들기" value="' + escAttr(g.title) + '"></label>' +
        '<label class="field"><span class="field-label">짧은 메모 (선택)</span><textarea class="input" name="memo" maxlength="160" rows="2" placeholder="어떤 게임인지 한 줄로 적어 보세요">' + esc(g.memo || '') + '</textarea></label>' +
        '<div class="field"><span class="field-label">담당자</span><div class="chip-options">' + memberChipOptionsHTML('assignee_id', g.assignee_id, true, '미정') + '</div></div>' +
        '<div class="field"><span class="field-label">진행 상태</span><div class="chip-options">' + statusChips + '</div></div>',
      onSubmit: async (fd) => {
        const title = String(fd.get('title') || '').trim();
        if (!title) { toast('게임 제목을 입력해 주세요.'); return false; }
        const status = String(fd.get('status') || 'idea');
        const row = {
          title: title.slice(0, 50),
          memo: String(fd.get('memo') || '').trim().slice(0, 160),
          assignee_id: String(fd.get('assignee_id') || '') || null,
          status: STATUS_MAP[status] ? status : 'idea',
          updated_at: nowISO()
        };
        if (isEdit) await adapter.update('game_tasks', g.id, row);
        else await adapter.insert('game_tasks', Object.assign({ created_at: nowISO() }, row));
        renderAll();
        toast(isEdit ? '게임 아이디어를 수정했어요.' : '새 아이디어를 추가했어요! 🎮', 'success');
      }
    });
  }

  async function advanceGame(id) {
    const t = state.game_tasks.find(x => x.id === id);
    if (!t) return;
    const idx = STATUSES.findIndex(s => s.id === t.status);
    const next = STATUSES[idx + 1];
    if (!next) return;
    await adapter.update('game_tasks', id, { status: next.id, updated_at: nowISO() });
    renderAll();
    if (next.id === 'done') toast('🎉 완성! 정말 멋져요!', 'success');
    else toast(next.emoji + ' ' + next.label + ' 단계로 옮겼어요!');
  }

  async function deleteGame(id) {
    closeOverlay();
    const ok = await uiConfirm({ title: '게임 아이디어 삭제', message: '이 게임 아이디어를 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('game_tasks', id);
    renderAll();
    toast('게임 아이디어를 삭제했어요.');
  }

  /* ===================================================================
     14. 렌더링 — 유튜브 수익화 트래커
     =================================================================== */
  function renderYoutube() {
    const all = state.youtube_channels;
    const totals = computeYtTotals();
    dom.ytSummary.innerHTML =
      '<div class="stat-tiles">' +
        '<div class="stat-tile"><span class="stat-num">' + totals.channels + '</span><span class="stat-label">가족 전체 채널</span></div>' +
        '<div class="stat-tile done"><span class="stat-num">' + totals.monetized + '</span><span class="stat-label">수익화 달성 채널</span><span class="stat-sub">2단계 ' + totals.stage2Done + ' · 1단계 ' + totals.stage1Only + '</span></div>' +
        '<div class="stat-tile"><span class="stat-num">' + formatCount(totals.subscribers) + '</span><span class="stat-label">총 구독자</span>' + (totals.subscribers >= 10000 ? '<span class="stat-sub">' + fmtNum(totals.subscribers) + '명</span>' : '') + '</div>' +
      '</div>';

    dom.ytFilter.innerHTML =
      '<button type="button" class="filter-chip' + (ui.ytFilter === 'all' ? ' active' : '') + '" data-action="yt-filter" data-id="all">전체 <span class="fc-count">' + all.length + '</span></button>' +
      state.family_members.map(m => {
        const n = all.filter(c => c.owner_id === m.id).length;
        return '<button type="button" class="filter-chip' + (ui.ytFilter === m.id ? ' active' : '') + '" data-action="yt-filter" data-id="' + escAttr(m.id) + '" style="--mc:' + escAttr(m.color) + '">' +
          '<span class="avatar xs" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' + esc(m.name) + ' <span class="fc-count">' + n + '</span>' +
        '</button>';
      }).join('');

    const curBasis = ytBasisSetting();
    dom.ytBasis.innerHTML = [['auto', '자동'], ['watch', '시청시간'], ['shorts', '쇼츠']].map(pair =>
      '<button type="button" class="seg-btn' + (curBasis === pair[0] ? ' active' : '') + '" data-action="yt-basis" data-basis="' + pair[0] + '">' + pair[1] + '</button>').join('');

    const items = all.map(c => ({ c: c, p: computeYtProgress(c) }));
    const filtered = ui.ytFilter === 'all' ? items : items.filter(x => x.c.owner_id === ui.ytFilter);
    const sorted = filtered.slice().sort((a, b) => {
      const ia = state.family_members.findIndex(m => m.id === a.c.owner_id);
      const ib = state.family_members.findIndex(m => m.id === b.c.owner_id);
      return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || String(a.c.created_at || '').localeCompare(String(b.c.created_at || ''));
    });

    if (!sorted.length) {
      dom.ytList.innerHTML = emptyState('📺', '아직 이 담당자의 채널이 없어요', '채널 추가로 유튜브 채널을 등록해 보세요!', '<button type="button" class="btn btn-primary" data-action="add-channel">＋ 채널 추가</button>');
    } else {
      dom.ytList.innerHTML = sorted.map(x => ytCardHTML(x.c, x.p)).join('');
    }
  }

  function ytStageRowHTML(stageNum, st, title, includeUploads) {
    const basisLabel = st.basis === 'shorts' ? '쇼츠 조회수 기준' : '시청시간 기준';
    const subsChip = '<span class="crit ' + (st.subsOk ? 'ok' : 'todo') + '">' + (st.subsOk ? '✓' : '○') + ' 구독자 ' + fmtNum(st.subs) + '/' + fmtNum(st.subsThreshold) + '명' +
      (!st.subsOk ? ' <em>(남은 ' + fmtNum(st.remSubs) + '명)</em>' : '') + '</span>';
    const uploadChip = includeUploads ? '<span class="crit ' + (st.uploadsOk ? 'ok' : 'todo') + '">' + (st.uploadsOk ? '✓' : '○') + ' 업로드 ' + fmtNum(st.uploads) + '/' + fmtNum(st.uploadsThreshold) + '개' +
      (!st.uploadsOk ? ' <em>(남은 ' + fmtNum(st.remUploads) + '개)</em>' : '') + '</span>' : '';
    const isShorts = st.basis === 'shorts';
    const viewChip = '<span class="crit ' + (st.viewsOk ? 'ok' : 'todo') + '">' + (st.viewsOk ? '✓' : '○') + ' ' + (isShorts ? '쇼츠 ' : '시청시간 ') +
      (isShorts
        ? formatCount(st.viewValue) + '/' + formatCount(st.viewThreshold) + '회' + (!st.viewsOk ? ' <em>(남은 ' + formatCount(st.remViews) + '회)</em>' : '')
        : fmtNum(st.viewValue) + '/' + fmtNum(st.viewThreshold) + '시간' + (!st.viewsOk ? ' <em>(남은 ' + fmtNum(st.remViews) + '시간)</em>' : '')) +
      '</span>';
    return '<div class="stage-row' + (st.achieved ? ' achieved' : '') + '">' +
      '<div class="stage-head">' +
        '<div class="stage-title"><span class="stage-num">' + stageNum + '단계</span> ' + title + ' <span class="stage-basis">' + basisLabel + '</span></div>' +
        '<div class="stage-pct">' + (st.achieved ? '달성 ✓' : st.percent + '%') + '</div>' +
      '</div>' +
      '<div class="stage-bar"><span style="width:' + st.percent + '%"></span></div>' +
      '<div class="stage-criteria">' + subsChip + uploadChip + viewChip + '</div>' +
      '<div class="stage-remaining">' + (st.achieved ? '🎉 모든 조건을 채웠어요!' : '남은 것: ' + esc(ytRemainingText(st, includeUploads))) + '</div>' +
    '</div>';
  }

  function ytCardHTML(c, p) {
    const a = memberOf(c.owner_id);
    let badge, badgeClass;
    if (p.achievedStage === 2) { badge = '🏆 2단계 달성 · 광고 수익'; badgeClass = 'gold'; }
    else if (p.achievedStage === 1) { badge = '🎉 1단계 달성'; badgeClass = 'green'; }
    else { badge = '🌱 수익화 준비 중'; badgeClass = ''; }
    const url = c.channel_url ? shortYtUrl(c.channel_url) : '';
    const meta = ytMetaFor(c);
    const totalVideosChip = (meta && meta.totalVideos != null)
      ? '<span class="yt-status tvid" title="YouTube 채널 페이지 기준">총 동영상 ' + fmtNum(meta.totalVideos) + '개</span>'
      : '';

    return '<article class="card yt-card" data-id="' + escAttr(c.id) + '">' +
      '<div class="yt-head">' +
        '<span class="avatar" style="background:' + hexToRgba(a.color, 0.18) + '">' + esc(a.emoji) + '</span>' +
        '<div class="yt-title-wrap">' +
          '<h3 class="yt-name">' + esc(c.name) + '</h3>' +
          '<div class="yt-meta">' +
            '<span class="chip-author" style="background:' + hexToRgba(a.color, 0.15) + ';color:' + darken(a.color, 0.28) + '">' + esc(a.emoji) + ' ' + esc(a.name) + '</span>' +
            '<span class="yt-status ' + badgeClass + '">' + badge + '</span>' +
            totalVideosChip +
            (url ? '<span class="yt-url">' + esc(url) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<button type="button" class="mini-btn yt-refresh-btn" data-action="yt-refresh" data-id="' + escAttr(c.id) + '" aria-label="구독자·최근 90일 업로드 새로 불러오기" title="🔄 지금 새로 불러오기">🔄</button>' +
        '<button type="button" class="mini-btn" data-action="edit-channel" data-id="' + escAttr(c.id) + '" aria-label="채널 수정" title="수정">✏️</button>' +
        '<button type="button" class="mini-btn" data-action="delete-channel" data-id="' + escAttr(c.id) + '" aria-label="채널 삭제" title="삭제">🗑️</button>' +
      '</div>' +
      '<div class="yt-stats-row">' +
        '<div><span class="ys-label">구독자</span><strong>' + fmtNum(c.subscribers) + '<small>명</small></strong></div>' +
        '<div><span class="ys-label">최근 1년 시청시간</span><strong>' + fmtNum(c.watch_hours) + '<small>시간</small></strong></div>' +
        '<div><span class="ys-label">최근 90일 쇼츠</span><strong>' + formatCount(c.shorts_views) + '<small>회</small></strong></div>' +
        '<div><span class="ys-label">최근 90일 업로드</span><strong>' + fmtNum(c.uploads_90d) + '<small>개</small></strong></div>' +
      '</div>' +
      '<div class="yt-stages">' +
        ytStageRowHTML(1, p.stage1, '팬 펀딩·쇼핑 등', true) +
        ytStageRowHTML(2, p.stage2, '광고 수익 창출', false) +
      '</div>' +
      (c.memo ? '<p class="yt-memo">📝 ' + esc(c.memo) + '</p>' : '') +
      '<div class="yt-quick">' +
        '<div class="quick-label">⚡ 숫자 빠른 수정 <span class="quick-tip">고치고 저장 → 오늘 날짜로 자동 갱신 · ‘350만’ 입력 OK</span></div>' +
        '<div class="quick-grid">' +
          '<label>구독자<input data-yt-quick="subscribers" value="' + escAttr(fmtNum(c.subscribers)) + '" inputmode="decimal" aria-label="구독자 수"></label>' +
          '<label>시청시간<input data-yt-quick="watch_hours" value="' + escAttr(fmtNum(c.watch_hours)) + '" inputmode="decimal" aria-label="최근 1년 시청시간"></label>' +
          '<label>쇼츠<input data-yt-quick="shorts_views" value="' + escAttr(formatCount(c.shorts_views)) + '" inputmode="decimal" aria-label="최근 90일 쇼츠 조회수"></label>' +
          '<label>업로드<input data-yt-quick="uploads_90d" value="' + escAttr(fmtNum(c.uploads_90d)) + '" inputmode="numeric" aria-label="최근 90일 업로드 수"></label>' +
        '</div>' +
        '<div class="yt-quick-foot">' +
          '<span class="yt-updated">마지막 업데이트: ' + esc(fmtDateShort(c.last_updated)) + (c.last_updated === todayStr() ? ' (오늘 ✓)' : '') + '</span>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="yt-save-quick" data-id="' + escAttr(c.id) + '">저장</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function openChannelModal(ch) {
    const isEdit = !!ch;
    const cur = getCurrentMember();
    const c = ch || {
      name: '', owner_id: cur ? cur.id : (state.family_members[0] || {}).id,
      channel_url: '', subscribers: 0, watch_hours: 0, shorts_views: 0, uploads_90d: 0,
      memo: '', last_updated: todayStr()
    };
    openFormModal({
      title: isEdit ? '✏️ 유튜브 채널 수정' : '📺 유튜브 채널 추가',
      submitLabel: isEdit ? '저장' : '채널 추가',
      sheetClass: 'wide-sheet',
      fieldsHTML:
        '<div class="input-row">' +
          '<label class="field"><span class="field-label">채널명</span><input class="input" name="name" type="text" maxlength="40" required placeholder="예: 우리 집 낚시 채널" value="' + escAttr(c.name) + '"></label>' +
          '<label class="field"><span class="field-label">마지막 업데이트일</span><input class="input" name="last_updated" type="date" value="' + escAttr(String(c.last_updated || todayStr()).slice(0, 10)) + '"></label>' +
        '</div>' +
        '<div class="field"><span class="field-label">담당자</span><div class="chip-options">' + memberChipOptionsHTML('owner_id', c.owner_id, false) + '</div></div>' +
        '<div class="field"><span class="field-label">채널 URL · @핸들 · 채널 ID (선택)</span>' +
          '<div class="yt-url-row">' +
            '<input class="input" name="channel_url" type="text" maxlength="200" placeholder="https://youtube.com/@handle 또는 @handle 또는 UC…" value="' + escAttr(c.channel_url || '') + '" autocomplete="off">' +
            '<button type="button" class="btn btn-ghost btn-sm yt-autofill-btn" data-action="yt-autofill">🔄 자동 불러오기</button>' +
          '</div>' +
          '<span class="hint small yt-autofill-hint" data-yt-autofill-hint aria-live="polite"></span>' +
        '</div>' +
        '<div class="quick-grid form-grid">' +
          '<label>구독자 수<input class="input" name="subscribers" type="text" inputmode="decimal" value="' + escAttr(fmtNum(c.subscribers)) + '"></label>' +
          '<label>최근 1년 공개 시청시간(시간)<input class="input" name="watch_hours" type="text" inputmode="decimal" value="' + escAttr(fmtNum(c.watch_hours)) + '"></label>' +
          '<label>최근 90일 쇼츠 조회수<input class="input" name="shorts_views" type="text" inputmode="decimal" value="' + escAttr(formatCount(c.shorts_views)) + '"></label>' +
          '<label>최근 90일 업로드 수<input class="input" name="uploads_90d" type="text" inputmode="numeric" value="' + escAttr(fmtNum(c.uploads_90d)) + '"></label>' +
        '</div>' +
        '<label class="field"><span class="field-label">메모 · 업로드 목표 (선택)</span><textarea class="input" name="memo" maxlength="160" rows="2" placeholder="예: 주 2회 올리기 · 다음 목표: 구독자 1,000명">' + esc(c.memo || '') + '</textarea></label>' +
        '<p class="hint small">※ ‘🔄 자동 불러오기’로 구독자 수·총 동영상 수·최근 90일 업로드 수(RSS 최대 15건 기준)를 무료로 가져와요. 시청시간·쇼츠 조회수는 YouTube Studio의 비공개 분석 지표라서 직접 입력해야 해요.</p>',
      onSubmit: async (fd, form) => {
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('채널명을 입력해 주세요.'); return false; }
        const ownerId = String(fd.get('owner_id') || '');
        if (!ownerId) { toast('담당자를 골라 주세요.'); return false; }
        const auto = (form && form._ytAuto) ? form._ytAuto : null;
        const url = String(fd.get('channel_url') || '').trim().slice(0, 200);
        const ident = parseYoutubeIdentifier(url);
        const lastUpdated = String(fd.get('last_updated') || '').trim();
        const row = {
          name: name.slice(0, 40),
          owner_id: ownerId,
          channel_url: url,
          channel_id: (ident && ident.type === 'id') ? ident.value : ((auto && auto.channelId) ? auto.channelId : (isEdit ? (ch.channel_id || '') : '')),
          subscribers: Math.round(parseNumberInput(fd.get('subscribers'))),
          watch_hours: parseNumberInput(fd.get('watch_hours')),
          shorts_views: Math.round(parseNumberInput(fd.get('shorts_views'))),
          uploads_90d: Math.round(parseNumberInput(fd.get('uploads_90d'))),
          memo: String(fd.get('memo') || '').trim().slice(0, 160),
          last_updated: /^\d{4}-\d{2}-\d{2}$/.test(lastUpdated) ? lastUpdated : todayStr()
        };
        if (auto) {
          rememberYtMeta(row.channel_id, row.channel_url, {
            channelId: auto.channelId, handle: auto.handle, title: auto.title,
            totalVideos: auto.totalVideos, uploads90d: auto.uploads90d,
            uploads90dCapped: auto.uploads90dCapped, fetchedAt: auto.fetchedAt
          }, row.name);
        }
        if (isEdit) await adapter.update('youtube_channels', c.id, row);
        else await adapter.insert('youtube_channels', Object.assign({ created_at: nowISO() }, row));
        renderAll();
        toast(isEdit ? '채널 정보를 수정했어요.' : '유튜브 채널을 추가했어요! 📺', 'success');
      }
    });
  }

  async function saveQuickYt(id) {
    const card = dom.ytList.querySelector('.yt-card[data-id="' + id + '"]');
    const ch = state.youtube_channels.find(c => c.id === id);
    if (!card || !ch) return;
    const read = (field) => {
      const input = card.querySelector('[data-yt-quick="' + field + '"]');
      return input ? parseNumberInput(input.value) : 0;
    };
    const next = {
      subscribers: Math.round(read('subscribers')),
      watch_hours: read('watch_hours'),
      shorts_views: Math.round(read('shorts_views')),
      uploads_90d: Math.round(read('uploads_90d'))
    };
    const changed = Object.keys(next).some(k => Number(ch[k] || 0) !== Number(next[k] || 0));
    if (!changed) { toast('바뀐 숫자가 없어요. 숫자를 고친 뒤 저장을 눌러 주세요.'); return; }
    await adapter.update('youtube_channels', id, Object.assign({}, next, { last_updated: todayStr() }));
    renderAll();
    toast('✅ 오늘 날짜로 업데이트했어요! 수익화 진행률도 새로 계산됐어요.', 'success');
  }

  function ytRefreshToastText(name, data, prevCh) {
    const parts = [];
    if (data.subscribers != null) {
      const prev = prevCh ? (Number(prevCh.subscribers) || 0) : null;
      parts.push('구독자 ' + fmtNum(data.subscribers) + '명' + (prev != null && prev !== Number(data.subscribers) ? ' (기존 ' + fmtNum(prev) + '명)' : ''));
    }
    const up = ytUploadsText(data);
    if (up) parts.push(up);
    else if (data.uploads90d == null) parts.push('최근 90일 업로드는 지금 못 불러왔어요(잠시 후 🔄 다시)');
    if (data.totalVideos != null) parts.push('총 동영상 ' + fmtNum(data.totalVideos) + '개');
    return '✅ ' + (data.title || name) + ' — ' + parts.join(' · ');
  }

  /* 카드의 🔄 — 구독자 수·최근 90일 업로드만 갱신해요.
     ★ patch에 watch_hours·shorts_views를 넣지 않으므로 그 값들은 그대로 보존돼요. */
  async function refreshYoutubeChannel(id, opts) {
    opts = opts || {};
    const ch = state.youtube_channels.find(c => c.id === id);
    if (!ch) return { ok: false, error: '채널을 찾지 못했어요.' };
    const rawTarget = String(ch.channel_url || '').trim() || String(ch.channel_id || '').trim();
    if (!rawTarget) {
      if (!opts.silent) toast('채널 주소(@핸들 또는 UC… 채널 ID)를 먼저 ✏️ 수정에서 입력해 주세요.');
      return { ok: false, error: '채널 주소가 없어요.' };
    }
    if (!opts.silent) toast('🔄 ' + ch.name + ' 정보를 불러오는 중…');
    const data = await fetchYoutubeInfo(rawTarget);
    if (!data.ok) {
      if (!opts.silent) toast('불러오지 못했어요: ' + (data.error || '알 수 없는 오류'), 'error');
      return { ok: false, error: data.error || '알 수 없는 오류' };
    }

    const prevSubs = Number(ch.subscribers) || 0;
    const patch = { last_updated: todayStr() };
    if (data.channelId && !ch.channel_id) patch.channel_id = data.channelId;
    if (data.subscribers != null) patch.subscribers = Math.round(Number(data.subscribers) || 0);
    if (data.uploads90d != null) patch.uploads_90d = Math.round(Number(data.uploads90d) || 0);

    await adapter.update('youtube_channels', id, patch);
    rememberYtMeta(patch.channel_id || ch.channel_id || data.channelId, ch.channel_url || data.url, data, ch.name);

    if (!opts.deferRender) {
      renderAll();
      toast(ytRefreshToastText(ch.name, data, { subscribers: prevSubs }), 'long');
    }
    return { ok: true, data: data };
  }

  let ytRefreshingAll = false;
  async function refreshAllYoutubeChannels(btn) {
    if (ytRefreshingAll) return;
    const list = state.youtube_channels.slice();
    if (!list.length) { toast('새로 불러올 채널이 없어요.'); return; }
    ytRefreshingAll = true;
    const origLabel = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ 불러오는 중…'; }
    let okCount = 0, failCount = 0, lastErr = '';
    try {
      for (let i = 0; i < list.length; i++) {
        const r = await refreshYoutubeChannel(list[i].id, { silent: true, deferRender: true });
        if (r && r.ok) okCount += 1;
        else { failCount += 1; if (r && r.error) lastErr = r.error; }
      }
      renderAll();
    } finally {
      ytRefreshingAll = false;
      if (btn) { btn.disabled = false; btn.textContent = origLabel || '🔄 전체'; }
    }
    if (okCount && !failCount) toast('✅ ' + okCount + '개 채널을 새로 불러왔어요.', 'success');
    else if (okCount && failCount) toast('✅ ' + okCount + '개 성공 · ⚠️ ' + failCount + '개는 못 불러왔어요' + (lastErr ? ' (' + lastErr + ')' : ''), 'long');
    else toast('불러오지 못했어요' + (lastErr ? ': ' + lastErr : ''), 'error');
  }

  /* 채널 추가/수정 모달의 ‘🔄 자동 불러오기’ — 채널명(비어 있으면)·구독자 수·최근 90일 업로드 수를 채워요. */
  async function autofillChannelModal(el) {
    const form = el.closest('#sheet-form');
    if (!form) return;
    const urlInput = form.querySelector('[name="channel_url"]');
    const hint = form.querySelector('[data-yt-autofill-hint]');
    const raw = String(urlInput ? urlInput.value : '').trim();
    if (!raw) {
      toast('채널 주소나 @핸들을 먼저 입력해 주세요.');
      if (urlInput) { try { urlInput.focus(); } catch (e) { /* ignore */ } }
      return;
    }
    const orig = el.textContent;
    el.disabled = true;
    el.textContent = '⏳ 불러오는 중…';
    if (hint) { hint.textContent = 'YouTube에서 채널 정보를 불러오고 있어요…'; hint.classList.remove('err'); }
    try {
      const data = await fetchYoutubeInfo(raw);
      if (!data.ok) {
        const err = data.error || '알 수 없는 오류';
        if (hint) { hint.textContent = '⚠️ ' + err; hint.classList.add('err'); }
        toast('불러오지 못했어요: ' + err, 'error');
        return;
      }
      const nameInput = form.querySelector('[name="name"]');
      let nameFilled = false;
      if (nameInput && !String(nameInput.value || '').trim() && data.title) { nameInput.value = data.title; nameFilled = true; }
      if (data.subscribers != null) {
        const inp = form.querySelector('[name="subscribers"]');
        if (inp) inp.value = fmtNum(data.subscribers);
      }
      if (data.uploads90d != null) {
        const inp = form.querySelector('[name="uploads_90d"]');
        if (inp) inp.value = fmtNum(data.uploads90d);
      }
      if (urlInput && data.url) urlInput.value = data.url;
      form._ytAuto = {
        channelId: data.channelId || '', handle: data.handle || '', title: data.title || '',
        totalVideos: (data.totalVideos === undefined ? null : data.totalVideos),
        uploads90d: (data.uploads90d === undefined ? null : data.uploads90d),
        uploads90dCapped: !!data.uploads90dCapped,
        fetchedAt: data.fetchedAt || nowISO()
      };
      const parts = [];
      if (data.subscribers != null) parts.push('구독자 ' + fmtNum(data.subscribers) + '명');
      if (data.totalVideos != null) parts.push('총 동영상 ' + fmtNum(data.totalVideos) + '개');
      const up = ytUploadsText(data);
      if (up) parts.push(up);
      const summary = '✅ ' + (data.title || '채널') + ' — ' + parts.join(' · ');
      if (hint) hint.textContent = summary + (nameFilled ? ' · 채널명도 자동으로 채웠어요.' : '') + ' (시청시간·쇼츠 조회수는 직접 입력)';
      toast(summary + (nameFilled ? ' · 채널명도 자동으로 채웠어요.' : ''), 'long');
    } finally {
      el.disabled = false;
      el.textContent = orig;
    }
  }

  async function deleteChannel(id) {
    const ch = state.youtube_channels.find(c => c.id === id);
    if (!ch) return;
    const ok = await uiConfirm({ title: '채널 삭제', message: '「' + ch.name + '」 채널을 삭제할까요?\n구독자 수·수익화 기록도 함께 사라져요.', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('youtube_channels', id);
    renderAll();
    toast('채널을 삭제했어요.');
  }

  /* ===================================================================
     15. 렌더링 — 학습 보드
     =================================================================== */
  function renderStudy() {
    const filter = ui.studyFilter;
    const inFilter = (id) => filter === 'all' || id === filter;
    dom.studyFilter.innerHTML =
      '<button type="button" class="filter-chip' + (filter === 'all' ? ' active' : '') + '" data-action="study-filter" data-id="all">전체</button>' +
      state.family_members.map(m =>
        '<button type="button" class="filter-chip' + (filter === m.id ? ' active' : '') + '" data-action="study-filter" data-id="' + escAttr(m.id) + '" style="--mc:' + escAttr(m.color) + '">' +
          '<span class="avatar xs" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' + esc(m.name) +
        '</button>').join('');

    const todayKey = todayDayKey();
    const selectedDay = ui.studyDay || todayKey;

    /* --- 학원 스케줄 --- */
    const academies = state.academy_schedules.filter(a => inFilter(a.child_id));
    const dayStrip = '<div class="week-strip" role="tablist" aria-label="요일 선택">' +
      WEEK_ORDER.map(k => {
        const cnt = academies.filter(a => (a.days || []).includes(k)).length;
        const isToday = k === todayKey;
        const isActive = k === selectedDay;
        return '<button type="button" class="week-day' + (isActive ? ' active' : '') + (isToday ? ' today' : '') + '" data-action="study-day" data-day="' + k + '" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '">' +
          '<span class="wd-label">' + DAY_LABELS[k] + '</span>' +
          '<span class="wd-dots">' + (cnt ? Array.from({ length: Math.min(cnt, 3) }).map(() => '<i></i>').join('') : '<i class="none"></i>') + '</span>' +
          (isToday ? '<span class="wd-today">오늘</span>' : '') +
        '</button>';
      }).join('') + '</div>';

    const dayList = academies.filter(a => (a.days || []).includes(selectedDay))
      .slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const dayIsToday = selectedDay === todayKey;
    const dayDetail = '<div class="day-detail-head"><strong>' + DAY_LABELS[selectedDay] + '요일' + (dayIsToday ? ' · 오늘' : '') + '</strong><span class="muted">수업 ' + dayList.length + '개</span></div>' +
      (dayList.length
        ? dayList.map(a => academyCardHTML(a, dayIsToday)).join('')
        : '<div class="empty small"><div class="empty-emoji" aria-hidden="true">🌈</div><div class="empty-desc">' + DAY_LABELS[selectedDay] + '요일에는 학원 일정이 없어요.</div></div>');

    const weekOverview = '<div class="week-overview"><div class="wo-title">이번 주 한눈에</div>' +
      WEEK_ORDER.map(k => {
        const list = academies.filter(a => (a.days || []).includes(k)).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
        if (!list.length) return '';
        return '<div class="wo-row' + (k === todayKey ? ' today' : '') + '">' +
          '<span class="wo-day">' + DAY_LABELS[k] + (k === todayKey ? ' <em>오늘</em>' : '') + '</span>' +
          '<span class="wo-items">' + list.map(a => {
            const ch = memberOf(a.child_id);
            return '<span class="wo-item" style="--mc:' + escAttr(ch.color) + '">' + (a.time ? '<b>' + esc(fmtTime12(a.time)) + '</b> ' : '') + esc(ch.name) + ' · ' + esc(a.title) + '</span>';
          }).join('') + '</span>' +
        '</div>';
      }).join('') + '</div>';

    const academySection = '<section class="card edu-section">' +
      '<div class="edu-section-head"><h3>🏫 학원 주간 스케줄</h3><button type="button" class="btn btn-primary btn-sm" data-action="add-academy">＋ 학원 추가</button></div>' +
      dayStrip + dayDetail + weekOverview +
    '</section>';

    /* --- 전화영어 · 전화국어 --- */
    const phones = state.phone_classes.filter(p => inFilter(p.child_id));
    const todayPhones = phones.filter(p => (p.days || []).includes(todayKey)).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const todayPhoneDone = todayPhones.filter(p => p.done_date === todayStr()).length;
    const phoneSummary = todayPhones.length
      ? '<div class="phone-today-banner"><strong>📞 오늘(' + DAY_LABELS[todayKey] + ') 전화수업 ' + todayPhones.length + '개 · ' + todayPhoneDone + '개 완료</strong>' +
          '<div class="ptb-list">' + todayPhones.map(p => {
            const ch = memberOf(p.child_id); const kd = phoneKindOf(p.kind); const done = p.done_date === todayStr();
            return '<span class="ptb-item' + (done ? ' done' : '') + '">' + esc(ch.emoji) + ' ' + esc(ch.name) + ' ' + esc(kd.label) + ' ' + esc(p.time ? fmtTime12(p.time) : '') + ' ' + (done ? '✓' : '⏳') + '</span>';
          }).join('') + '</div></div>'
      : '<div class="phone-today-banner empty-today"><strong>📞 오늘(' + DAY_LABELS[todayKey] + ')은 전화수업이 없어요</strong><span class="muted"> 다음 수업 날을 기다려요!</span></div>';

    const phoneCards = phones.length
      ? phones.slice().sort((a, b) => {
          const ia = state.family_members.findIndex(m => m.id === a.child_id);
          const ib = state.family_members.findIndex(m => m.id === b.child_id);
          return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || String(a.time || '').localeCompare(String(b.time || ''));
        }).map(phoneCardHTML).join('')
      : '<div class="empty small"><div class="empty-emoji" aria-hidden="true">📞</div><div class="empty-desc">등록된 전화수업이 없어요.</div></div>';

    const phoneSection = '<section class="card edu-section">' +
      '<div class="edu-section-head"><h3>📞 전화영어 · 전화국어</h3><button type="button" class="btn btn-primary btn-sm" data-action="add-phone">＋ 수업 추가</button></div>' +
      phoneSummary + phoneCards +
    '</section>';

    /* --- 수학 진도표 --- */
    const books = state.math_progress.filter(b => inFilter(b.child_id));
    const mathSection = '<section class="card edu-section">' +
      '<div class="edu-section-head"><h3>🧮 수학 진도표</h3><button type="button" class="btn btn-primary btn-sm" data-action="add-book">＋ 교재 추가</button></div>' +
      (books.length
        ? books.map(mathCardHTML).join('')
        : '<div class="empty small"><div class="empty-emoji" aria-hidden="true">🧮</div><div class="empty-desc">등록된 수학 교재가 없어요. ‘＋ 교재 추가’로 시작해 보세요!</div></div>') +
    '</section>';

    dom.studyBody.innerHTML = '<div class="study-grid">' +
      '<div class="study-col">' + academySection + phoneSection + '</div>' +
      '<div class="study-col">' + mathSection + '</div>' +
    '</div>';
  }

  function academyCardHTML(a, isToday) {
    const ch = memberOf(a.child_id);
    const tp = fmtTimeParts(a.time);
    return '<div class="edu-card academy-card' + (isToday ? ' today' : '') + '" style="--mc:' + escAttr(ch.color) + '">' +
      '<div class="edu-time">' + (a.time ? '<span>' + tp.ampm + '</span><strong>' + tp.hhmm + '</strong>' : '<strong>시간 미정</strong>') + '</div>' +
      '<div class="edu-main">' +
        '<div class="edu-title">' + esc(a.title) + '</div>' +
        '<div class="edu-meta">' + childChipHTML(ch) + (a.memo ? ' <span class="edu-memo">' + esc(a.memo) + '</span>' : '') + '</div>' +
      '</div>' +
      '<div class="edu-actions">' +
        '<button type="button" class="mini-btn" data-action="edit-academy" data-id="' + escAttr(a.id) + '" aria-label="학원 수정">✏️</button>' +
        '<button type="button" class="mini-btn" data-action="delete-academy" data-id="' + escAttr(a.id) + '" aria-label="학원 삭제">🗑️</button>' +
      '</div>' +
    '</div>';
  }

  function phoneCardHTML(p) {
    const ch = memberOf(p.child_id);
    const kd = phoneKindOf(p.kind);
    const todayKey = todayDayKey();
    const todayClass = (p.days || []).includes(todayKey);
    const doneToday = p.done_date === todayStr();
    const daysPills = WEEK_ORDER.map(k =>
      '<span class="day-pill' + ((p.days || []).includes(k) ? ' on' : '') + (k === todayKey ? ' today' : '') + '">' + DAY_LABELS[k] + '</span>').join('');
    return '<div class="edu-card phone-card' + (todayClass ? ' today' : '') + (doneToday ? ' done' : '') + '" style="--mc:' + escAttr(kd.color) + '">' +
      '<div class="phone-left">' +
        '<div class="phone-kind" style="background:' + hexToRgba(kd.color, 0.14) + ';color:' + darken(kd.color, 0.2) + '">' + kd.emoji + ' ' + kd.label + '</div>' +
        '<div class="phone-days">' + daysPills + '</div>' +
      '</div>' +
      '<div class="edu-main">' +
        '<div class="edu-title">' + (p.title ? esc(p.title) + ' ' : kd.label + ' ') + childChipHTML(ch) + '</div>' +
        '<div class="edu-meta">🕒 ' + (p.time ? esc(fmtTime12(p.time)) : '시간 미정') + '</div>' +
        (p.memo ? '<div class="edu-memo-line">📝 ' + esc(p.memo) + '</div>' : '') +
      '</div>' +
      '<div class="phone-right">' +
        (todayClass
          ? '<button type="button" class="phone-check-btn' + (doneToday ? ' done' : '') + '" data-action="toggle-phone-done" data-id="' + escAttr(p.id) + '" aria-pressed="' + (doneToday ? 'true' : 'false') + '">' + (doneToday ? '✓ 오늘 완료' : '오늘 완료 체크') + '</button>'
          : '<span class="no-class">오늘 수업 없음</span>') +
        '<div class="edu-actions">' +
          '<button type="button" class="mini-btn" data-action="edit-phone" data-id="' + escAttr(p.id) + '" aria-label="전화수업 수정">✏️</button>' +
          '<button type="button" class="mini-btn" data-action="delete-phone" data-id="' + escAttr(p.id) + '" aria-label="전화수업 삭제">🗑️</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function mathCardHTML(b) {
    const ch = memberOf(b.child_id);
    const st = mathStats(b);
    const unitsHtml = st.units.length
      ? st.units.map(u =>
          '<li class="unit' + (u.done ? ' done' : '') + '">' +
            '<button type="button" class="unit-check' + (u.done ? ' done' : '') + '" data-action="toggle-unit" data-book="' + escAttr(b.id) + '" data-unit="' + escAttr(u.id) + '" aria-pressed="' + (u.done ? 'true' : 'false') + '" aria-label="' + escAttr(u.title + (u.done ? ' 완료 취소' : ' 완료 체크')) + '">' + (u.done ? '✓' : '') + '</button>' +
            '<span class="unit-title">' + esc(u.title) + '</span>' +
            '<button type="button" class="mini-btn unit-del" data-action="delete-unit" data-book="' + escAttr(b.id) + '" data-unit="' + escAttr(u.id) + '" aria-label="단원 삭제" title="단원 삭제">✕</button>' +
          '</li>').join('')
      : '<li class="unit-empty">아직 단원이 없어요. 아래에 첫 단원을 추가해 보세요!</li>';

    return '<div class="edu-card math-card" style="--mc:' + escAttr(ch.color) + '">' +
      '<div class="math-head">' +
        '<div class="edu-main">' +
          '<div class="math-title">' + childChipHTML(ch) + ' <span>' + esc(b.book) + '</span></div>' +
          '<div class="math-sub">' + st.done + '/' + st.total + ' 단원 완료 · <strong>' + st.pct + '%</strong></div>' +
        '</div>' +
        '<div class="edu-actions">' +
          '<button type="button" class="mini-btn" data-action="edit-book" data-id="' + escAttr(b.id) + '" aria-label="교재 수정">✏️</button>' +
          '<button type="button" class="mini-btn" data-action="delete-book" data-id="' + escAttr(b.id) + '" aria-label="교재 삭제">🗑️</button>' +
        '</div>' +
      '</div>' +
      '<div class="progress math-progress"><span style="width:' + st.pct + '%"></span></div>' +
      '<ul class="unit-list">' + unitsHtml + '</ul>' +
      '<form class="unit-add-form" data-unit-form data-book="' + escAttr(b.id) + '" autocomplete="off">' +
        '<input class="input" name="unitTitle" type="text" maxlength="40" placeholder="새 단원 이름 (예: 일차방정식)" aria-label="새 단원 이름">' +
        '<button type="submit" class="btn btn-ghost btn-sm">＋ 단원 추가</button>' +
      '</form>' +
    '</div>';
  }

  function openAcademyModal(academy) {
    const isEdit = !!academy;
    const a = academy || { child_id: defaultChildId(), title: '', days: [ui.studyDay || todayDayKey()], time: '16:00', memo: '' };
    const dayChips = WEEK_ORDER.map(k =>
      '<label class="day-check"><input type="checkbox" name="days" value="' + k + '"' + ((a.days || []).includes(k) ? ' checked' : '') + '><span>' + DAY_LABELS[k] + '</span></label>').join('');
    openFormModal({
      title: isEdit ? '✏️ 학원 일정 수정' : '🏫 학원 일정 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<div class="field"><span class="field-label">아이</span><div class="chip-options">' + memberChipOptionsHTML('child_id', a.child_id, false) + '</div></div>' +
        '<label class="field"><span class="field-label">과목 · 학원명</span><input class="input" name="title" type="text" maxlength="40" required placeholder="예: 수학 학원" value="' + escAttr(a.title) + '"></label>' +
        '<div class="field"><span class="field-label">요일 (여러 개 선택 가능)</span><div class="day-checks">' + dayChips + '</div></div>' +
        '<label class="field"><span class="field-label">시간</span><input class="input" name="time" type="time" value="' + escAttr(a.time || '') + '"></label>' +
        '<label class="field"><span class="field-label">장소 · 픽업 메모 (선택)</span><input class="input" name="memo" type="text" maxlength="120" placeholder="예: 학원 버스 16:50 · 아빠 픽업" value="' + escAttr(a.memo || '') + '"></label>',
      onSubmit: async (fd) => {
        const title = String(fd.get('title') || '').trim();
        if (!title) { toast('과목·학원명을 입력해 주세요.'); return false; }
        const childId = String(fd.get('child_id') || '');
        if (!childId) { toast('아이를 골라 주세요.'); return false; }
        const formEl = dom.overlayRoot ? dom.overlayRoot.querySelector('#sheet-form') : document.getElementById('sheet-form');
        const days = formEl ? $$('input[name="days"]:checked', formEl).map(el => el.value) : [];
        if (!days.length) { toast('요일을 하나 이상 골라 주세요.'); return false; }
        const row = {
          child_id: childId, title: title.slice(0, 40),
          days: sortDays(days), time: String(fd.get('time') || '').trim().slice(0, 5),
          memo: String(fd.get('memo') || '').trim().slice(0, 120)
        };
        if (isEdit) await adapter.update('academy_schedules', a.id, row);
        else await adapter.insert('academy_schedules', Object.assign({ created_at: nowISO() }, row));
        ui.studyDay = row.days[0] || ui.studyDay;
        renderAll();
        toast(isEdit ? '학원 일정을 수정했어요.' : '학원 일정을 추가했어요! 🏫', 'success');
      }
    });
  }

  function openPhoneModal(phone) {
    const isEdit = !!phone;
    const p = phone || { child_id: defaultChildId(), kind: 'english', title: '', days: [ui.studyDay || todayDayKey()], time: '16:00', memo: '' };
    const kindChips = PHONE_KINDS.map(k =>
      '<label class="chip-option"><input type="radio" name="kind" value="' + k.id + '"' + (p.kind === k.id ? ' checked' : '') + '><span class="chip-face" style="--mc:' + k.color + '">' + k.emoji + ' ' + k.label + '</span></label>').join('');
    const dayChips = WEEK_ORDER.map(k =>
      '<label class="day-check"><input type="checkbox" name="days" value="' + k + '"' + ((p.days || []).includes(k) ? ' checked' : '') + '><span>' + DAY_LABELS[k] + '</span></label>').join('');
    openFormModal({
      title: isEdit ? '✏️ 전화수업 수정' : '📞 전화영어·전화국어 수업 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<div class="field"><span class="field-label">아이</span><div class="chip-options">' + memberChipOptionsHTML('child_id', p.child_id, false) + '</div></div>' +
        '<div class="field"><span class="field-label">수업 종류</span><div class="chip-options">' + kindChips + '</div></div>' +
        '<label class="field"><span class="field-label">수업 이름 (선택)</span><input class="input" name="title" type="text" maxlength="40" placeholder="예: 첫걸음 전화영어 (비워 두면 종류 이름으로 표시)" value="' + escAttr(p.title || '') + '"></label>' +
        '<div class="field"><span class="field-label">요일 (여러 개 선택 가능)</span><div class="day-checks">' + dayChips + '</div></div>' +
        '<label class="field"><span class="field-label">시간</span><input class="input" name="time" type="time" value="' + escAttr(p.time || '') + '"></label>' +
        '<label class="field"><span class="field-label">메모 (숙제 · 복습 한 줄)</span><input class="input" name="memo" type="text" maxlength="100" placeholder="예: 단어 10개 복습하기" value="' + escAttr(p.memo || '') + '"></label>',
      onSubmit: async (fd) => {
        const childId = String(fd.get('child_id') || '');
        if (!childId) { toast('아이를 골라 주세요.'); return false; }
        const kind = String(fd.get('kind') || 'english');
        const formEl = document.getElementById('sheet-form');
        const days = formEl ? $$('input[name="days"]:checked', formEl).map(el => el.value) : [];
        if (!days.length) { toast('요일을 하나 이상 골라 주세요.'); return false; }
        const row = {
          child_id: childId, kind: PHONE_KIND_MAP[kind] ? kind : 'other',
          title: String(fd.get('title') || '').trim().slice(0, 40),
          days: sortDays(days), time: String(fd.get('time') || '').trim().slice(0, 5),
          memo: String(fd.get('memo') || '').trim().slice(0, 100)
        };
        if (isEdit) await adapter.update('phone_classes', p.id, row);
        else await adapter.insert('phone_classes', Object.assign({ done_date: null, created_at: nowISO() }, row));
        renderAll();
        toast(isEdit ? '전화수업을 수정했어요.' : '전화수업을 추가했어요! 📞', 'success');
      }
    });
  }

  function openBookModal(book) {
    const isEdit = !!book;
    const b = book || { child_id: defaultChildId(), book: '' };
    openFormModal({
      title: isEdit ? '✏️ 수학 교재 수정' : '🧮 수학 교재 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<div class="field"><span class="field-label">아이</span><div class="chip-options">' + memberChipOptionsHTML('child_id', b.child_id, false) + '</div></div>' +
        '<label class="field"><span class="field-label">교재 · 과정명</span><input class="input" name="book" type="text" maxlength="50" required placeholder="예: 중1 수학 (1학기)" value="' + escAttr(b.book) + '"></label>' +
        '<p class="hint small">교재를 만든 뒤 카드에서 단원을 하나씩 추가하고 완료 체크할 수 있어요.</p>',
      onSubmit: async (fd) => {
        const bookName = String(fd.get('book') || '').trim();
        if (!bookName) { toast('교재·과정명을 입력해 주세요.'); return false; }
        const childId = String(fd.get('child_id') || '');
        if (!childId) { toast('아이를 골라 주세요.'); return false; }
        const row = { child_id: childId, book: bookName.slice(0, 50) };
        if (isEdit) await adapter.update('math_progress', b.id, row);
        else await adapter.insert('math_progress', Object.assign({ units: [], created_at: nowISO() }, row));
        renderAll();
        toast(isEdit ? '교재를 수정했어요.' : '교재를 추가했어요! 이제 단원을 추가해 보세요 🧮', 'success');
      }
    });
  }

  async function toggleUnit(bookId, unitId) {
    const book = state.math_progress.find(b => b.id === bookId);
    if (!book) return;
    const units = (Array.isArray(book.units) ? book.units : []).map(u => u.id === unitId ? Object.assign({}, u, { done: !u.done }) : u);
    await adapter.update('math_progress', bookId, { units: units });
    renderAll();
    if (units.length && units.every(u => u.done)) toast('🎉 교재 한 권 완주! 정말 대단해요!', 'success');
  }
  async function deleteUnit(bookId, unitId) {
    const book = state.math_progress.find(b => b.id === bookId);
    if (!book) return;
    const unit = (book.units || []).find(u => u.id === unitId);
    const ok = await uiConfirm({ title: '단원 삭제', message: '「' + (unit ? unit.title : '이 단원') + '」을(를) 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    const units = (book.units || []).filter(u => u.id !== unitId);
    await adapter.update('math_progress', bookId, { units: units });
    renderAll();
    toast('단원을 삭제했어요.');
  }
  async function deleteBook(bookId) {
    const book = state.math_progress.find(b => b.id === bookId);
    if (!book) return;
    const ok = await uiConfirm({ title: '교재 삭제', message: '「' + book.book + '」 교재와 단원 목록을 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('math_progress', bookId);
    renderAll();
    toast('교재를 삭제했어요.');
  }
  async function deleteAcademy(id) {
    const ok = await uiConfirm({ title: '학원 일정 삭제', message: '이 학원 일정을 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('academy_schedules', id);
    renderAll();
    toast('학원 일정을 삭제했어요.');
  }
  async function deletePhone(id) {
    const ok = await uiConfirm({ title: '전화수업 삭제', message: '이 전화수업을 삭제할까요?', confirmText: '삭제', danger: true });
    if (!ok) return;
    await adapter.remove('phone_classes', id);
    renderAll();
    toast('전화수업을 삭제했어요.');
  }
  async function togglePhoneDone(id) {
    const p = state.phone_classes.find(x => x.id === id);
    if (!p) return;
    const todayKey = todayDayKey();
    if (!(p.days || []).includes(todayKey)) { toast('오늘은 이 수업이 있는 날이 아니에요.'); return; }
    const wasDone = p.done_date === todayStr();
    await adapter.update('phone_classes', id, { done_date: wasDone ? null : todayStr() });
    renderAll();
    if (!wasDone) {
      const ch = memberOf(p.child_id);
      const kd = phoneKindOf(p.kind);
      const todayList = state.phone_classes.filter(x => (x.days || []).includes(todayKey) && (ui.studyFilter === 'all' || x.child_id === ui.studyFilter));
      if (todayList.length && todayList.every(x => x.done_date === todayStr())) toast('🎉 오늘 전화수업 모두 완료! 최고예요!', 'success');
      else toast(ch.emoji + ' ' + ch.name + ' ' + kd.label + ' 오늘 완료! 👍', 'success');
    }
  }

  /* ===================================================================
     16. 우리 집 AI (채팅 · 음성 입력 · TTS · 로컬 데모)
     =================================================================== */
  function isLocalDevEnv() {
    try {
      if (location.protocol === 'file:') return true;
      const h = location.hostname;
      return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
    } catch (e) { return true; }
  }
  function isTtsSupported() {
    return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
  }
  function pickKoreanVoice() {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      return voices.find(v => /^ko([-_]|$)/i.test(v.lang)) || voices.find(v => /Korean|한국/i.test(v.name)) || null;
    } catch (e) { return null; }
  }
  function speakText(text) {
    if (!isTtsSupported() || !aiTtsOn) return;
    try {
      window.speechSynthesis.cancel();
      const clean = String(text || '').replace(/[*#`_>]/g, '').replace(/\n+/g, '. ').slice(0, 900);
      if (!clean.trim()) return;
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'ko-KR';
      const v = pickKoreanVoice();
      if (v) u.voice = v;
      u.rate = 1.0;
      u.pitch = 1.05;
      u.onstart = () => { ui.speaking = true; renderAIControls(); };
      u.onend = () => { ui.speaking = false; currentUtterance = null; renderAIControls(); };
      u.onerror = () => { ui.speaking = false; currentUtterance = null; renderAIControls(); };
      currentUtterance = u;
      ui.speaking = true;
      renderAIControls();
      window.speechSynthesis.speak(u);
    } catch (e) {
      console.warn('TTS error', e);
      ui.speaking = false;
      renderAIControls();
    }
  }
  function stopSpeaking() {
    try { if (isTtsSupported()) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    ui.speaking = false;
    currentUtterance = null;
    renderAIControls();
  }

  function aiMessageHTML(m) {
    if (m.role === 'user') {
      return '<div class="ai-msg user"><div class="ai-bubble user-bubble">' + esc(m.content) + '</div></div>';
    }
    const tag = m.source === 'gemini' ? '✨ Gemini' : (m.source === 'demo' ? '🤖 체험 모드 데모' : '');
    return '<div class="ai-msg ai">' +
      '<div class="ai-avatar" aria-hidden="true">🤖</div>' +
      '<div class="ai-msg-body">' +
        '<div class="ai-bubble ai-bubble-a">' + esc(m.content) + '</div>' +
        ((tag || m.note)
          ? '<div class="ai-meta">' +
              (tag ? '<span class="ai-tag ' + escAttr(m.source || '') + '">' + tag + '</span>' : '') +
              (m.note ? '<span class="ai-note">' + esc(m.note) + '</span>' : '') +
            '</div>'
          : '') +
      '</div>' +
    '</div>';
  }

  function renderAIControls() {
    if (!dom.aiBadge) return;
    let badge = '🤖 가족 데이터 연결됨';
    if (ui.aiServerMode === 'gemini') badge = '✨ Gemini 연결됨';
    else if (ui.aiServerMode === 'demo') badge = '🟠 체험(데모) 모드';
    dom.aiBadge.textContent = badge;
    dom.aiBadge.className = 'ai-badge ' + (ui.aiServerMode || '');

    dom.aiTtsToggle.classList.toggle('on', aiTtsOn);
    dom.aiTtsToggle.setAttribute('aria-pressed', aiTtsOn ? 'true' : 'false');
    dom.aiTtsToggle.textContent = aiTtsOn ? '🔊' : '🔇';
    dom.aiTtsToggle.setAttribute('aria-label', aiTtsOn ? '읽어주기 끄기 (지금 켜짐)' : '읽어주기 켜기 (지금 꺼짐)');
    dom.aiTtsToggle.title = aiTtsOn ? '읽어주기 ON' : '읽어주기 OFF';
    dom.aiStopTts.hidden = !ui.speaking;

    const hints = [];
    if (!speechSupported) hints.push('🎤 이 브라우저는 음성 인식을 지원하지 않아요. (PC는 Chrome·Edge 최신, 아이폰은 Safari 최신에서 마이크 버튼을 쓸 수 있어요)');
    if (!isTtsSupported()) hints.push('🔊 이 브라우저는 음성 읽어주기를 지원하지 않아요.');
    dom.aiHint.hidden = hints.length === 0;
    dom.aiHint.innerHTML = hints.map(h => '<span>' + esc(h) + '</span>').join('');

    dom.aiMic.classList.toggle('listening', listening);
    dom.aiMic.textContent = listening ? '⏹' : '🎤';
    dom.aiMic.setAttribute('aria-label', listening ? '음성 인식 멈추기' : '마이크로 말해서 보내기');
    dom.aiSend.disabled = aiBusy;
    renderAiQuota();
  }

  /* ---------- 오늘 AI 사용량 (한도 그래프 · YouTube Studio 스타일 가로 막대) ---------- */
  const AI_QUOTA_DEFAULT_LIMIT = 500;
  function aiQuotaResetHour() {
    const h = aiUsage && aiUsage.resetHourKst;
    return (Number.isFinite(Number(h)) && h !== null && h !== '') ? Number(h) : 17;
  }
  function aiQuotaHourText() {
    const hour = aiQuotaResetHour();
    return (hour < 10 ? '0' : '') + hour + ':00';
  }
  function applyAiUsage(usage) {
    if (!usage || typeof usage !== 'object') return;
    const limit = Number(usage.limit) > 0 ? Math.floor(Number(usage.limit)) : AI_QUOTA_DEFAULT_LIMIT;
    const used = Math.max(0, Math.floor(Number(usage.used) || 0));
    const rh = Number(usage.resetHourKst);
    aiUsage = {
      used: used,
      limit: limit,
      remaining: Math.max(0, limit - used),
      quotaDate: usage.quotaDate || (aiUsage && aiUsage.quotaDate) || '',
      resetHourKst: (usage.resetHourKst !== undefined && usage.resetHourKst !== null && Number.isFinite(rh)) ? rh : 17
    };
    renderAiQuota();
  }
  function renderAiQuota() {
    if (!dom.aiQuotaBar) return;
    const limit = aiUsage ? aiUsage.limit : AI_QUOTA_DEFAULT_LIMIT;
    const used = aiUsage ? aiUsage.used : 0;
    const rawPct = limit > 0 ? (used / limit) * 100 : 0;
    const pct = Math.max(0, Math.min(100, Math.round(rawPct)));
    const pctText = (used > 0 && pct === 0) ? (Math.round(rawPct * 10) / 10) + '%' : pct + '%';
    const hourText = aiQuotaHourText();
    if (dom.aiQuotaLabel) dom.aiQuotaLabel.textContent = '오늘 AI 사용량 (' + hourText + ' 리셋)';
    if (dom.aiQuotaCount) dom.aiQuotaCount.textContent = used + ' / ' + limit + '회 (' + pctText + ')';
    if (dom.aiQuotaFill) dom.aiQuotaFill.style.width = (used > 0 ? Math.max(rawPct, 1.2) : 0).toFixed(1).replace(/\.0$/, '') + '%';
    dom.aiQuotaBar.classList.toggle('warn', pct >= 70 && pct < 90);
    dom.aiQuotaBar.classList.toggle('hot', pct >= 90);
    dom.aiQuotaBar.setAttribute('aria-label', '오늘 AI 사용량 ' + used + ' / ' + limit + '회, ' + pctText + '. 매일 ' + hourText + '에 초기화');
    dom.aiQuotaBar.title = '매일 한국시간 ' + hourText + '(태평양 자정)에 초기화 · 분당 15회 제한';
  }
  async function refreshAiUsage() {
    if (isLocalDevEnv()) { renderAiQuota(); return; }
    if (aiUsageLoading) return;
    aiUsageLoading = true;
    try {
      const res = await fetch('/api/chat?usage=1&familyCode=' + encodeURIComponent(FAMILY_CODE), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && data.used !== undefined) applyAiUsage(data);
        else renderAiQuota();
      } else {
        renderAiQuota();
      }
    } catch (e) {
      console.warn('AI usage fetch failed', e);
    } finally {
      aiUsageLoading = false;
    }
  }
  function showAiQuotaInfo() {
    toast('📊 매일 한국시간 ' + aiQuotaHourText() + '(태평양 자정)에 초기화돼요 · 분당 15회까지 쓸 수 있어요', 'long');
  }

  function scrollAIMessages() {
    if (!dom.aiMessages) return;
    dom.aiMessages.scrollTop = dom.aiMessages.scrollHeight;
  }

  function renderAI() {
    if (!dom.aiMessages) return;
    if (dom.aiChips) {
      dom.aiChips.innerHTML = '';
      dom.aiChips.hidden = true;
    }

    const el = dom.aiMessages;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (!aiMessages.length) {
      el.innerHTML = '<div class="ai-empty">' +
        '<div class="empty-emoji" aria-hidden="true">🤖</div>' +
        '<div class="empty-title">우리 집 AI에게 물어보세요!</div>' +
        '<div class="empty-desc">일정·할 일·식당 투표·게임 보드·유튜브 수익화·학습 데이터를 함께 보고 답해요.<br>궁금한 걸 적거나 🎤 마이크 버튼을 누르고 말해 보세요!</div>' +
      '</div>';
    } else {
      el.innerHTML = aiMessages.map(aiMessageHTML).join('') +
        (aiBusy
          ? '<div class="ai-msg ai pending"><div class="ai-avatar" aria-hidden="true">🤖</div><div class="ai-bubble ai-bubble-a typing"><span></span><span></span><span></span></div></div>'
          : '');
      if (nearBottom || aiBusy) requestAnimationFrame(scrollAIMessages);
    }
    renderAIControls();
  }

  function aiChatForApi() {
    return aiMessages.slice(-12).filter(m => m && typeof m.content === 'string' && m.content.trim()).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
  }

  async function sendAIMessage(textArg) {
    if (aiBusy) { toast('앞의 답변을 기다리는 중이에요. 잠시만요!'); return; }
    const text = String(textArg != null ? textArg : (dom.aiInput ? dom.aiInput.value : '')).trim();
    if (!text) return;
    if (!getCurrentMember()) { openMemberPicker(); return; }
    if (textArg == null && dom.aiInput) { dom.aiInput.value = ''; autoGrow(dom.aiInput, 110); }
    stopSpeaking();

    aiMessages.push({ role: 'user', content: text.slice(0, 600) });
    aiBusy = true;
    saveAiChat();
    renderAI();
    scrollAIMessages();

    let reply = null, source = 'demo', note = '';
    const localEnv = isLocalDevEnv();
    if (!localEnv) {
      try {
        const payload = {
          messages: aiChatForApi(),
          context: buildFamilyContext(),
          familyCode: FAMILY_CODE,
          today: todayStr()
        };
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        let data = null;
        try { data = await res.json(); } catch (e) { data = null; }
        if (res.ok && data && typeof data.reply === 'string' && data.reply.trim()) {
          reply = data.reply.trim();
          source = 'gemini';
          ui.aiServerMode = 'gemini';
          if (data.usage) applyAiUsage(data.usage);
        } else {
          if (data && data.usage) applyAiUsage(data.usage);
          const reason = data && data.error ? data.error : ('HTTP ' + res.status);
          note = '⚠️ 서버 AI: ' + String(reason).slice(0, 120);
        }
      } catch (err) {
        console.warn('AI server fetch failed', err);
      }
    }
    if (!reply) {
      await wait(localEnv ? 450 : 300);
      reply = buildDemoReply(text);
      source = 'demo';
      if (ui.aiServerMode !== 'gemini' || localEnv) ui.aiServerMode = 'demo';
      if (!localEnv) note = (note ? note + ' · ' : '') + '서버 AI에 연결되지 않아 가족 데이터로 계산한 체험 모드 답변이에요.';
    }
    aiBusy = false;
    aiMessages.push({ role: 'assistant', content: reply, source: source, note: note || undefined });
    saveAiChat();
    renderAI();
    scrollAIMessages();
    if (aiTtsOn) speakText(reply);
  }

  /* ---------- 체험(데모) 모드 답변 ---------- */
  function buildDemoReply(text) {
    const q = String(text || '').toLowerCase();
    const has = function () { for (let i = 0; i < arguments.length; i++) { if (q.indexOf(arguments[i]) !== -1) return true; } return false; };
    const t = todayStr();
    const todayKey = todayDayKey();
    const dLabel = DAY_LABELS[todayKey];

    if (has('안녕', '반가', '누구니', '누구야', '뭐 할 수', '도와줘')) {
      const m = getCurrentMember();
      return (m ? m.emoji + ' ' + m.name + ', 안녕하세요! ' : '안녕하세요! ') +
        '오늘은 ' + fmtKoreanDate(t) + '이에요.\n' +
        '저는 우리 집 일정·할 일·식당 투표·게임 보드·유튜브 수익화·학습 데이터를 보고 답해 주는 가족 도우미예요.\n' +
        '“수익화 제일 가까운 채널?” “오늘 할 일 정리” “식당 후보 골라줘” “첫째 수학 진도?” “오늘 애들 학원 몇 시야?” 처럼 물어보세요!';
    }

    if (has('유튜브', '수익화', '구독자', '채널', '유튜버', '쇼츠')) {
      const totals = computeYtTotals();
      if (!totals.channels) return '아직 등록된 유튜브 채널이 없어요. 📺 유튜브 탭의 ‘＋ 채널 추가’로 시작해 보세요!';
      const lines = ['📺 가족 채널은 모두 ' + totals.channels + '개, 구독자 합계 ' + fmtNum(totals.subscribers) + '명이에요.'];
      const items = state.youtube_channels.map(c => ({ c: c, p: computeYtProgress(c) }));
      const achieved = items.filter(x => x.p.achievedStage > 0);
      if (achieved.length) {
        lines.push('• 이미 수익화 달성: ' + achieved.map(x => x.c.name + '(' + memberOf(x.c.owner_id).name + ', ' + x.p.achievedStage + '단계' + (x.p.achievedStage === 2 ? '·광고 수익' : '') + ')').join(', '));
      }
      const close = findClosestYtChannel();
      if (close) {
        const c = close.item.c, st = close.target === 1 ? close.item.p.stage1 : close.item.p.stage2;
        const owner = memberOf(c.owner_id);
        if (!close.allDone) {
          lines.push('• 수익화에 제일 가까운 채널은 ' + owner.emoji + ' ' + owner.name + '의 「' + c.name + '」이에요!');
          lines.push('  - ' + close.target + '단계까지 ' + st.percent + '% (' + (st.basis === 'shorts' ? '쇼츠 조회수' : '시청시간') + ' 기준이 더 가까워요)');
          lines.push('  - 남은 것: ' + ytRemainingText(st, close.target === 1));
        } else {
          lines.push('• 모든 채널이 2단계 수익화까지 달성했어요! 🏆');
        }
        const others = items.filter(x => !close || x.c.id !== close.item.c.id);
        if (others.length) {
          lines.push('• 다른 채널: ' + others.map(x => x.c.name + ' ' + (x.p.achievedStage === 0 ? '1단계 ' + x.p.stage1.percent + '%' : x.p.achievedStage + '단계 달성')).join(' · '));
        }
      }
      lines.push('💡 시청시간·쇼츠 조회수·업로드는 YouTube Studio에서 확인해 유튜브 탭의 ⚡ 빠른 수정으로 넣어 주세요.');
      return lines.join('\n');
    }

    if (has('수학', '진도', '교재', '단원')) {
      let books = state.math_progress.map(b => ({ b: b, child: memberOf(b.child_id), st: mathStats(b) }));
      if (!books.length) return '수학 진도표가 아직 비어 있어요. 📚 학습 탭의 ‘＋ 교재 추가’로 시작해 보세요!';
      const askedChild = state.family_members.find(m => q.indexOf(m.name.toLowerCase()) !== -1);
      if (askedChild) books = books.filter(x => x.b.child_id === askedChild.id);
      if (!books.length) return askedChild.emoji + ' ' + askedChild.name + '의 수학 진도표는 아직 없어요. 학습 탭에서 교재를 추가해 주세요!';
      const lines = ['🧮 ' + (askedChild ? askedChild.emoji + ' ' + askedChild.name + '의 ' : '가족 ') + '수학 진도 현황이에요.'];
      books.forEach(x => {
        lines.push('• ' + x.child.emoji + ' ' + x.child.name + ' — 「' + x.b.book + '」 ' + x.st.done + '/' + x.st.total + '단원 완료 (' + x.st.pct + '%)');
        if (askedChild && x.st.units.length) {
          lines.push('  - 단원: ' + x.st.units.map(u => (u.done ? '✓ ' : '○ ') + u.title).join(', '));
        }
        lines.push('  - ' + (x.st.next ? '다음 단원: ' + x.st.next.title : '모든 단원을 끝냈어요! 🎉'));
      });
      return lines.join('\n');
    }

    if (has('전화')) {
      const todayClasses = state.phone_classes.filter(p => (p.days || []).includes(todayKey)).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      if (!todayClasses.length) {
        return '📞 오늘(' + dLabel + '요일)은 전화수업이 없는 날이에요.\n등록된 전화수업: ' +
          (state.phone_classes.length ? state.phone_classes.map(p => memberOf(p.child_id).name + ' ' + phoneKindOf(p.kind).label + '(' + sortDays(p.days).map(k => DAY_LABELS[k]).join('·') + ')').join(', ') : '아직 없음');
      }
      const lines = ['📞 오늘(' + dLabel + '요일) 전화수업은 ' + todayClasses.length + '개예요.'];
      todayClasses.forEach(p => {
        const ch = memberOf(p.child_id); const kd = phoneKindOf(p.kind); const done = p.done_date === t;
        lines.push('• ' + (p.time ? fmtTime12(p.time) + ' ' : '') + ch.emoji + ' ' + ch.name + ' ' + kd.label + (p.title ? ' (' + p.title + ')' : '') + ' — ' + (done ? '오늘 완료 ✓' : '아직 안 했어요') + (p.memo ? ' · 메모: ' + p.memo : ''));
      });
      return lines.join('\n');
    }

    if (has('학원', '몇 시', '시간표', '스케줄')) {
      const todayList = state.academy_schedules.filter(a => (a.days || []).includes(todayKey)).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      const phoneToday = state.phone_classes.filter(p => (p.days || []).includes(todayKey)).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      if (todayList.length || phoneToday.length) {
        const lines = ['🏫 오늘(' + dLabel + '요일) 아이들 일정이에요.'];
        todayList.forEach(a => {
          const ch = memberOf(a.child_id);
          lines.push('• ' + (a.time ? fmtTime12(a.time) + ' ' : '') + ch.emoji + ' ' + ch.name + ' — ' + a.title + (a.memo ? ' (' + a.memo + ')' : ''));
        });
        phoneToday.forEach(p => {
          const ch = memberOf(p.child_id); const kd = phoneKindOf(p.kind); const done = p.done_date === t;
          lines.push('• ' + (p.time ? fmtTime12(p.time) + ' ' : '') + ch.emoji + ' ' + ch.name + ' — ' + (p.title || kd.label) + (done ? ' ✓ 완료' : ''));
        });
        return lines.join('\n');
      }
      // 오늘 없으면 다음 학원 있는 날 찾기
      for (let i = 1; i <= 7; i++) {
        const d = new Date(); d.setDate(d.getDate() + i);
        const k = dayKeyOfDate(d);
        const list = state.academy_schedules.filter(a => (a.days || []).includes(k)).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
        if (list.length) {
          return '🏫 오늘(' + dLabel + '요일)은 학원이 없어요.\n다음 학원(' + DAY_LABELS[k] + '요일): ' + list.map(a => fmtTime12(a.time) + ' ' + memberOf(a.child_id).name + ' ' + a.title).join(', ');
        }
      }
      return '🏫 등록된 학원 일정이 아직 없어요. 📚 학습 탭에서 추가해 보세요!';
    }

    if (has('할 일', '할일', '심부름', '집안일', '청소')) {
      const list = state.chores.filter(c => c.due_date === t);
      if (!list.length) return '✅ 오늘 할 일은 아직 없어요. 할 일 탭의 ‘＋ 할 일’로 추가해 보세요!';
      const done = list.filter(c => c.done).length;
      const lines = ['✅ 오늘 할 일은 ' + list.length + '개, 그중 ' + done + '개 완료했어요.'];
      list.forEach(c => {
        const a = c.assignee_id ? memberOf(c.assignee_id) : null;
        lines.push('• ' + (c.done ? '✓' : '○') + ' ' + c.title + ' — ' + (a ? a.emoji + ' ' + a.name : '담당자 미정') + (c.done ? ' (완료)' : ''));
      });
      if (done < list.length) lines.push('남은 일은 할 일 탭의 🎲 랜덤 뽑기로 담당자를 새로 정할 수도 있어요!');
      else lines.push('오늘 할 일을 모두 끝냈어요! 🎉');
      return lines.join('\n');
    }

    if (has('식당', '투표', '메뉴', '뭐 먹', '저녁', '점심', '배달')) {
      const open = state.restaurant_polls.filter(p => p.status !== 'closed');
      const lines = [];
      if (open.length) {
        open.forEach(p => {
          const st = pollStats(p.id);
          const sorted = st.opts.slice().sort((a, b) => (st.counts[b.id] - st.counts[a.id]) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
          lines.push('🍽️ 「' + p.title + '」 — 지금 ' + st.total + '표가 모였어요.');
          sorted.forEach((o, i) => {
            const medal = st.counts[o.id] > 0 ? (i === 0 ? '🥇 ' : i === 1 ? '🥈 ' : i === 2 ? '🥉 ' : '') : '';
            lines.push('• ' + medal + o.name + ' ' + (st.counts[o.id] || 0) + '표' + (o.menu ? ' (' + o.menu + ')' : ''));
          });
          const votedIds = new Set(st.votes.map(v => v.voter_id));
          const notVoted = state.family_members.filter(m => !votedIds.has(m.id));
          if (sorted.length) {
            const top = sorted.filter(o => (st.counts[o.id] || 0) === (st.counts[sorted[0].id] || 0)).map(o => o.name);
            if (st.total === 0) lines.push('아직 표가 없어서 첫 후보인 「' + sorted[0].name + '」을(를) 추천해요!');
            else if (top.length > 1) lines.push('지금은 ' + top.join(' · ') + '이(가) ' + (st.counts[sorted[0].id] || 0) + '표로 공동 1위예요!');
            else lines.push('지금 1위는 「' + top[0] + '」 (' + (st.counts[sorted[0].id] || 0) + '표)!');
          }
          if (notVoted.length) lines.push('아직 투표 전: ' + notVoted.map(m => m.emoji + ' ' + m.name).join(', ') + ' — 한 표가 결과를 바꿀 수 있어요!');
        });
      } else {
        lines.push('🍽️ 진행 중인 식당 투표가 없어요. 투표 탭에서 ‘＋ 새 투표’로 만들어 보세요!');
      }
      const closed = state.restaurant_polls.filter(p => p.status === 'closed').slice(-1)[0];
      if (closed) {
        const w = pollWinnerInfo(closed.id);
        if (w.winners.length) lines.push('🗂️ 지난 투표 「' + closed.title + '」 당첨: ' + w.winners.map(o => o.name).join(' · ') + ' (' + w.max + '표)');
      }
      return lines.join('\n');
    }

    if (has('게임', '아이디어', '보드')) {
      const total = state.game_tasks.length;
      const c = { idea: 0, making: 0, test: 0, done: 0 };
      state.game_tasks.forEach(g => { if (c[g.status] !== undefined) c[g.status] += 1; });
      if (!total) return '🎮 게임 보드가 비어 있어요. 게임 탭의 ‘＋ 새 아이디어’로 첫 아이디어를 올려 보세요!';
      const lines = ['🎮 게임 보드에는 모두 ' + total + '개가 있어요. (완성 ' + c.done + '개 · 진행 중 ' + (total - c.done) + '개)'];
      STATUSES.forEach(st => {
        const list = state.game_tasks.filter(g => g.status === st.id);
        if (list.length) lines.push(st.emoji + ' ' + st.label + ': ' + list.map(g => g.title + (g.assignee_id ? '(' + memberOf(g.assignee_id).name + ')' : '')).join(', '));
      });
      if (has('추천', '새로', '뭐 만들', '아이디어')) {
        lines.push('예시 아이디어를 몇 개 더 제안해요:');
        lines.push('• 🏃 달리기 게임 — 점프하며 장애물을 피하고 최고 점수에 도전!');
        lines.push('• 🧩 가족 초성 퀴즈 — 가족 이름·좋아하는 음식 초성 맞히기');
        lines.push('• 🐱 냥발 잡기 — 움직이는 고양이 발을 잡아 점수를 얻어요');
      } else {
        lines.push('카드의 ‘다음 단계 →’ 버튼으로 상태를 옮길 수 있어요!');
      }
      return lines.join('\n');
    }

    if (has('일정', '약속', '행사', '언제')) {
      const todayList = eventsOnDate(t);
      const upcoming = state.events.filter(e => e.date > t).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time || '').localeCompare(String(b.time || ''))).slice(0, 4);
      const lines = ['📅 오늘은 ' + fmtKoreanDate(t) + '이에요.'];
      if (todayList.length) todayList.forEach(e => lines.push('• 오늘 ' + (e.time ? fmtTime12(e.time) + ' ' : '') + e.title + (e.memo ? ' (' + e.memo + ')' : '')));
      else lines.push('• 오늘은 따로 일정이 없어요.');
      if (upcoming.length) {
        lines.push('다가오는 일정:');
        upcoming.forEach(e => lines.push('• ' + fmtKoreanDate(e.date) + ' ' + (e.time ? fmtTime12(e.time) + ' ' : '') + e.title));
      }
      return lines.join('\n');
    }

    /* 기본: 오늘의 우리 집 요약 */
    const lines = ['오늘은 ' + fmtKoreanDate(t) + '이에요.'];
    const todayEvents = eventsOnDate(t);
    lines.push('📅 ' + (todayEvents.length ? '오늘 일정: ' + todayEvents.map(e => (e.time ? fmtTime12(e.time) + ' ' : '') + e.title).join(', ') : '오늘은 일정이 없어요.'));
    const chores = state.chores.filter(c => c.due_date === t);
    lines.push('✅ 오늘 할 일: ' + (chores.length ? chores.filter(c => c.done).length + '/' + chores.length + '개 완료' : '아직 없음'));
    const openPoll = state.restaurant_polls.find(p => p.status !== 'closed');
    if (openPoll) {
      const w = pollWinnerInfo(openPoll.id);
      const sorted = w.st.opts.slice().sort((a, b) => (w.st.counts[b.id] - w.st.counts[a.id]));
      lines.push('🍽️ 식당 투표 「' + openPoll.title + '」: ' + (sorted.length ? (w.st.total ? '1위 ' + sorted[0].name + ' (' + (w.st.counts[sorted[0].id] || 0) + '표)' : '아직 표 없음') : '후보 없음'));
    }
    const close = findClosestYtChannel();
    if (close && !close.allDone) {
      const c = close.item.c; const st = close.target === 1 ? close.item.p.stage1 : close.item.p.stage2;
      lines.push('📺 수익화에 제일 가까운 채널: ' + c.name + ' (' + close.target + '단계 ' + st.percent + '%, 남은 것: ' + ytRemainingText(st, close.target === 1) + ')');
    }
    const academyToday = state.academy_schedules.filter(a => (a.days || []).includes(todayKey));
    lines.push('🏫 오늘 학원: ' + (academyToday.length ? academyToday.map(a => memberOf(a.child_id).name + ' ' + a.title + ' ' + fmtTime12(a.time)).join(', ') : '없음'));
    lines.push('');
    lines.push('“수익화 제일 가까운 채널?” “오늘 할 일 정리” “식당 후보 골라줘” “첫째 수학 진도?” “오늘 애들 학원 몇 시야?” 처럼 물어보세요!');
    return lines.join('\n');
  }

  /* ---------- 음성 입력 (SpeechRecognition) ---------- */
  function toggleVoiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast('이 브라우저는 음성 인식을 지원하지 않아요. PC는 Chrome·Edge 최신, 아이폰은 Safari 최신에서 마이크 버튼을 쓸 수 있어요.', 'long');
      return;
    }
    if (listening && recognition) {
      try { recognition.stop(); } catch (e) { /* ignore */ }
      return;
    }
    if (aiBusy) { toast('앞의 답변을 기다리는 중이에요. 잠시 후 다시 눌러 주세요.'); return; }
    try { recognition = new SR(); } catch (e) { toast('음성 인식을 시작하지 못했어요.', 'error'); return; }
    recognition.lang = 'ko-KR';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    speechTextBuffer = '';
    lastHeardText = '';

    recognition.onstart = () => { listening = true; renderAIControls(); };
    recognition.onresult = (ev) => {
      let finalText = '';
      let interimText = '';
      try {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res.isFinal) finalText += res[0].transcript; else interimText += res[0].transcript;
        }
      } catch (e) { /* ignore */ }
      if (finalText) speechTextBuffer += finalText;
      if (interimText) lastHeardText = interimText;
      const preview = (speechTextBuffer + interimText).trim();
      if (dom.aiInput) { dom.aiInput.value = preview; autoGrow(dom.aiInput, 110); }
    };
    recognition.onerror = (ev) => {
      listening = false;
      renderAIControls();
      const code = ev && ev.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') toast('마이크 권한을 허용해 주세요. (주소창 옆 마이크 아이콘에서 허용)', 'long');
      else if (code === 'no-speech') toast('잘 안 들렸어요. 마이크 버튼을 다시 눌러 말해 주세요.');
      else if (code === 'audio-capture') toast('마이크를 찾지 못했어요. 기기 마이크를 확인해 주세요.');
      else if (code !== 'aborted') toast('음성 인식에 문제가 생겼어요: ' + code);
      speechTextBuffer = '';
      lastHeardText = '';
    };
    recognition.onend = () => {
      listening = false;
      renderAIControls();
      const heard = (speechTextBuffer || lastHeardText || '').trim();
      speechTextBuffer = '';
      lastHeardText = '';
      if (heard) {
        if (dom.aiInput) { dom.aiInput.value = ''; autoGrow(dom.aiInput, 110); }
        // ★ 말이 끝나면 버튼을 누를 필요 없이 자동으로 전송!
        sendAIMessage(heard);
      } else if (dom.aiInput) {
        dom.aiInput.value = '';
        autoGrow(dom.aiInput, 110);
      }
    };
    try {
      recognition.start();
      toast('🎤 듣고 있어요. 말씀하세요! (말이 끝나면 자동으로 전송돼요)');
    } catch (e) {
      toast('음성 인식을 시작하지 못했어요.', 'error');
    }
  }

  function toggleTTS() {
    aiTtsOn = !aiTtsOn;
    settings.ttsOn = aiTtsOn;
    saveSettings();
    if (!aiTtsOn) stopSpeaking();
    renderAIControls();
    toast(aiTtsOn ? '🔊 답변 읽어주기를 켰어요.' : '🔇 답변 읽어주기를 껐어요.');
  }

  async function clearAiChat() {
    const ok = await uiConfirm({ title: 'AI 대화 지우기', message: '이 기기에 저장된 AI 대화 기록을 지울까요?', confirmText: '지우기' });
    if (!ok) return;
    aiMessages = [];
    saveAiChat();
    stopSpeaking();
    renderAI();
    toast('AI 대화를 지웠어요.');
  }

  /* ===================================================================
     17. 설정 · 가족 구성원 관리 · 데이터 관리 · 잠금
     =================================================================== */
  function renderSettings() {
    const cur = settings.currentMemberId;
    let modeBox;
    if (mode === 'cloud') {
      const stTxt = connectionStatus === 'online' ? '실시간 연결됨 🟢' : connectionStatus === 'error' ? '실시간 연결이 불안정해요 🟠' : '연결 확인 중…';
      modeBox = '<div class="mode-box cloud"><strong>☁️ Supabase 실시간 모드 · ' + stTxt + '</strong>' +
        '<p>가족 코드: <code>' + esc(FAMILY_CODE) + '</code> · 가족 모두가 같은 데이터를 실시간으로 함께 봐요.</p></div>';
    } else {
      modeBox = '<div class="mode-box"><strong>🟠 로컬 체험 모드</strong>' +
        '<p>지금은 <strong>이 기기의 브라우저</strong>에만 저장돼요. 가족 각자의 폰·태블릿에서 같이 쓰려면 <code>config.js</code>에 Supabase를 연결하세요. 방법은 <code>DEPLOY_GUIDE.md</code>에 있어요.</p></div>';
    }
    const ytApiLine = '📺 유튜브 자동 불러오기: <strong>켜짐</strong> — 카드의 🔄 또는 ‘🔄 자동 불러오기’로 구독자·최근 90일 업로드 수를 무료로 가져와요. (<code>/api/youtube</code> · API 키 불필요)';
    const aiLine = ui.aiServerMode === 'gemini'
      ? '🤖 우리 집 AI: <strong>Gemini 연결됨</strong> (<code>/api/chat</code> 서버를 거쳐요)'
      : '🤖 우리 집 AI: <strong>체험(데모) 모드</strong> — Cloudflare Pages에 배포하고 <code>GEMINI_API_KEY</code>를 넣으면 Gemini가 답해요.';

    /* 🔔 알림 설정 화면 값 */
    const ns = NOTIFY.state();
    const soundNowText = ns.soundChoice === 'chime'
      ? '지금은 기본 차임 합성음으로 울려요.'
      : (ns.soundAvail[ns.soundChoice] === 'missing'
        ? '음성 파일을 찾지 못해 기본 차임으로 대신 울려요.'
        : '지금은 “' + esc(ns.soundLabel) + '” 목소리 알림음으로 울려요 🎤');
    const soundOptionsHTML = Object.keys(NOTIFY_SOUNDS).map((key) => {
      const s = NOTIFY_SOUNDS[key];
      const on = ns.soundChoice === key;
      const missing = key !== 'chime' && ns.soundAvail[key] === 'missing';
      return '<button type="button" class="sound-option' + (on ? ' active' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-action="pick-sound" data-sound="' + escAttr(key) + '">' +
        '<span class="sound-radio" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="sound-meta"><strong>' + esc(s.label) + '</strong>' +
          '<span class="sound-sub">' + (key === 'chime' ? 'Web Audio 합성 차임' : (missing ? '파일 없음 · 기본 차임으로 대체' : 'sounds/' + esc(s.file))) + '</span>' +
        '</span>' +
        (on ? '<span class="sound-playing" aria-hidden="true">🔊</span>' : '') +
      '</button>';
    }).join('');
    const targetChip = (kind, label, on) =>
      '<button type="button" class="nt-chip' + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-action="toggle-notify-target" data-kind="' + kind + '">' +
        '<span class="nt-check" aria-hidden="true">' + (on ? '✓' : '＋') + '</span>' + label + '</button>';
    const push = ns.push;

    dom.settingsBody.innerHTML =
      '<div class="settings-top">' +
        '<button type="button" class="btn btn-ghost btn-back" data-action="close-settings">← 돌아가기</button>' +
        '<h2 class="view-title">⚙️ 설정</h2>' +
      '</div>' +

      '<section class="card settings-card">' +
        '<h3>👨‍👩‍👧‍👦 가족 구성원 <span class="muted">(' + state.family_members.length + '명)</span></h3>' +
        '<p class="hint">이름·이모지·색상을 우리 가족에 맞게 바꿔 보세요. 새 구성원도 추가할 수 있어요.</p>' +
        '<ul class="member-list">' + state.family_members.map(m =>
          '<li class="member-row">' +
            '<span class="avatar" style="background:' + hexToRgba(m.color, 0.18) + ';border-color:' + hexToRgba(m.color, 0.5) + '">' + esc(m.emoji) + '</span>' +
            '<div class="member-info"><strong>' + esc(m.name) + '</strong><span class="swatch" style="background:' + escAttr(m.color) + '"></span>' + (m.id === cur ? '<span class="chip cur">나</span>' : '') + '</div>' +
            '<button type="button" class="mini-btn" data-action="edit-member" data-id="' + escAttr(m.id) + '" aria-label="' + escAttr(m.name) + ' 수정" title="수정">✏️</button>' +
            '<button type="button" class="mini-btn" data-action="delete-member" data-id="' + escAttr(m.id) + '" aria-label="' + escAttr(m.name) + ' 삭제" title="삭제">🗑️</button>' +
          '</li>').join('') + '</ul>' +
        '<button type="button" class="btn btn-ghost" data-action="add-member">＋ 가족 구성원 추가</button>' +
      '</section>' +

      '<section class="card settings-card">' +
        '<h3>🙋 지금 나는 누구?</h3>' +
        '<p class="hint">메시지·일정을 남길 때 작성자로 표시돼요. 언제든 바꿀 수 있어요.</p>' +
        '<div class="member-pick-row">' + state.family_members.map(m =>
          '<button type="button" class="member-pick' + (m.id === cur ? ' active' : '') + '" data-action="switch-member" data-id="' + escAttr(m.id) + '" style="--mc:' + escAttr(m.color) + '">' +
            '<span class="avatar xs" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' +
            '<span>' + esc(m.name) + '</span>' +
            (m.id === cur ? '<span class="pick-check" aria-hidden="true">✓</span>' : '') +
          '</button>').join('') + '</div>' +
      '</section>' +

      '<section class="card settings-card" id="notify-settings-card">' +
        '<h3>🔔 알림 설정</h3>' +
        '<p class="hint">가족이 새 채팅·공지를 남기거나, 나에게 할 일을 맡기거나, 새 식당 투표를 열면 알림음과 배너로 알려 줘요.</p>' +
        '<div class="switch-row">' +
          '<div><strong>🔔 알림음 켜기</strong><p class="hint">' + soundNowText + '</p></div>' +
          '<button type="button" class="switch' + (ns.sound ? ' on' : '') + '" role="switch" aria-checked="' + (ns.sound ? 'true' : 'false') + '" data-action="toggle-notify-sound" aria-label="알림음 켜기 끄기"><span class="knob"></span></button>' +
        '</div>' +
        '<div class="notify-block">' +
          '<span class="field-label">알림음 선택</span>' +
          '<div class="sound-options" role="radiogroup" aria-label="알림음 선택">' + soundOptionsHTML + '</div>' +
        '</div>' +
        '<div class="notify-block">' +
          '<span class="field-label">알림 대상</span>' +
          '<div class="notify-target-chips" role="group" aria-label="알림 대상">' +
            targetChip('chat', '💬 채팅·📌 공지', ns.chat) +
            targetChip('chore', '✅ 할 일', ns.chore) +
            targetChip('poll', '🍽️ 투표', ns.poll) +
          '</div>' +
        '</div>' +
        '<div class="row-actions wrap">' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="notify-test-sound">🔊 알림음 테스트</button>' +
        '</div>' +
        '<p class="hint small">소리는 이 기기에서만 울려요. 처음 한 번 화면을 톡 누르면 브라우저가 소리를 허용해요.</p>' +
      '</section>' +

      '<section class="card settings-card" id="notify-push-card">' +
        '<h3>📲 휴대폰 알림 (웹 푸시)</h3>' +
        '<p class="hint">앱을 닫아 두어도 폰 알림으로 알려 주는 기능이에요. (HTTPS 배포 후 사용 가능 · 안드로이드 Chrome 추천)</p>' +
        '<div class="push-status ' + push.key + '">' +
          '<span class="push-dot" aria-hidden="true"></span>' +
          '<strong>' + esc(push.label) + '</strong>' +
          '<span class="push-detail">' + esc(push.detail) + '</span>' +
        '</div>' +
        '<div class="row-actions wrap">' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="enable-push">📲 푸시 알림 켜기 (잠금화면 알림)</button>' +
        '</div>' +
        '<p class="hint small">' + (ns.vapidKey
            ? '✅ 무료 웹 푸시가 준비됐어요. 버튼을 한 번 누르고 ‘허용’하면 앱을 닫아 둬도 가족이 보낸 채팅·공지·할 일·투표가 잠금화면 알림으로 와요.'
            : '※ 지금은 앱을 열고 있을 때 알림이 울려요. <code>config.js</code>의 <code>VAPID_PUBLIC_KEY</code>와 푸시 서버를 연결하면 화면이 꺼져 있어도 알림이 와요.') + '</p>' +
      '</section>' +

      '<section class="card settings-card">' +
        '<h3>🔒 가족 입장 잠금 (간단 PIN)</h3>' +
        '<div class="switch-row">' +
          '<div><strong>' + (settings.pinEnabled ? '잠금이 켜져 있어요' : '잠금이 꺼져 있어요') + '</strong>' +
          '<p class="hint">앱을 열 때 가족 비밀번호(PIN)를 물어봐요.</p></div>' +
          '<button type="button" class="switch' + (settings.pinEnabled ? ' on' : '') + '" role="switch" aria-checked="' + (settings.pinEnabled ? 'true' : 'false') + '" data-action="toggle-pin" aria-label="PIN 잠금 켜기 끄기"><span class="knob"></span></button>' +
        '</div>' +
        (settings.pinEnabled
          ? '<div class="row-actions">' +
              '<button type="button" class="btn btn-ghost btn-sm" data-action="change-pin">PIN 바꾸기</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-action="lock-now">지금 잠그기</button>' +
            '</div>'
          : '') +
        '<p class="hint small">※ 이 잠금은 아이들이 잠깐 못 들어오게 하는 <strong>간단 장치</strong>예요. PIN을 잊으면 잠금 화면의 ‘PIN을 잊었어요’로 풀 수 있어요. 인터넷에 공개 배포해 진짜 보호가 필요하면 <code>DEPLOY_GUIDE.md</code>의 Supabase Auth 안내를 참고하세요.</p>' +
      '</section>' +

      '<section class="card settings-card">' +
        '<h3>💾 저장 방식 · 연결 상태</h3>' + modeBox +
        '<p class="hint small">' + ytApiLine + '</p>' +
        '<p class="hint small">' + aiLine + '</p>' +
      '</section>' +

      '<section class="card settings-card">' +
        '<h3>🧰 데이터 관리</h3>' +
        '<div class="row-actions wrap">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="export-json">📤 JSON으로 내보내기</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="reset-sample">🔄 예시 데이터로 되돌리기</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger" data-action="clear-content">🧹 내용만 모두 지우기</button>' +
        '</div>' +
        '<p class="hint small">‘예시 데이터로 되돌리기’는 지금 내용을 지우고 처음 예시 상태(5인 가족 · 예시 채널 6개 · 예시 학습/게임 포함)로 돌아가요. ‘내용만 모두 지우기’는 가족 구성원과 설정은 남겨요.</p>' +
      '</section>' +

      '<p class="app-foot">우리 가족 허브 · 1차 버전 · ' + (mode === 'cloud' ? 'Supabase 실시간 모드' : '로컬 체험 모드') + '</p>';
  }

  /* ---------- 구성원 추가/수정/삭제 ---------- */
  function openMemberModal(member) {
    const isEdit = !!member;
    const m = member || { name: '', emoji: '🙂', color: COLOR_PRESETS[1] };
    const emojiGrid = EMOJI_PRESETS.map(e => '<button type="button" class="emoji-pick" data-emoji="' + e + '">' + e + '</button>').join('');
    const colorRow = COLOR_PRESETS.map(c => '<button type="button" class="color-pick' + (c.toLowerCase() === String(m.color).toLowerCase() ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="색상 ' + c + '"></button>').join('');
    openFormModal({
      title: isEdit ? '✏️ 가족 구성원 수정' : '👋 가족 구성원 추가',
      submitLabel: isEdit ? '저장' : '추가하기',
      fieldsHTML:
        '<label class="field"><span class="field-label">이름</span><input class="input" name="name" type="text" maxlength="12" required placeholder="예: 할머니" value="' + escAttr(m.name) + '" autocomplete="off"></label>' +
        '<div class="field"><span class="field-label">이모지</span>' +
          '<div class="emoji-row"><input class="input emoji-input" name="emoji" type="text" maxlength="8" value="' + escAttr(m.emoji) + '" aria-label="이모지 직접 입력">' +
          '<div class="emoji-grid">' + emojiGrid + '</div></div>' +
        '</div>' +
        '<div class="field"><span class="field-label">색상</span>' +
          '<div class="color-row">' + colorRow +
            '<label class="color-custom" title="직접 고르기"><input type="color" name="color" value="' + escAttr(m.color) + '" aria-label="색상 직접 고르기"><span aria-hidden="true">🎨</span></label>' +
          '</div>' +
        '</div>',
      onMount(form) {
        const emojiInput = form.querySelector('input[name="emoji"]');
        const colorInput = form.querySelector('input[name="color"]');
        $$('.emoji-pick', form).forEach(b => b.addEventListener('click', () => {
          emojiInput.value = b.dataset.emoji;
          $$('.emoji-pick', form).forEach(x => x.classList.toggle('active', x === b));
        }));
        $$('.color-pick', form).forEach(b => b.addEventListener('click', () => {
          colorInput.value = b.dataset.color;
          $$('.color-pick', form).forEach(x => x.classList.toggle('active', x === b));
        }));
        if (colorInput) colorInput.addEventListener('input', () => {
          $$('.color-pick', form).forEach(x => x.classList.toggle('active', x.dataset.color.toLowerCase() === colorInput.value.toLowerCase()));
        });
      },
      onSubmit: async (fd) => {
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('이름을 입력해 주세요.'); return false; }
        const dup = state.family_members.some(x => x.name === name && (!isEdit || x.id !== m.id));
        if (dup) { toast('같은 이름의 구성원이 이미 있어요.'); return false; }
        let emoji = String(fd.get('emoji') || '').trim() || '🙂';
        if (emoji.length > 8) emoji = emoji.slice(0, 8);
        let color = String(fd.get('color') || '').trim();
        if (!/^#[0-9a-fA-F]{6}$/.test(color)) color = '#F26B4D';
        const row = { name: name.slice(0, 12), emoji: emoji, color: color };
        if (isEdit) await adapter.update('family_members', m.id, row);
        else await adapter.insert('family_members', Object.assign({ created_at: nowISO() }, row));
        renderAll();
        toast(isEdit ? '구성원 정보를 수정했어요.' : '가족 구성원을 추가했어요! 🎉', 'success');
      }
    });
  }

  async function deleteMember(id) {
    const m = state.family_members.find(x => x.id === id);
    if (!m) return;
    if (state.family_members.length <= 1) { toast('가족 구성원은 최소 한 명은 있어야 해요.'); return; }
    const ok = await uiConfirm({
      title: '가족 구성원 삭제',
      message: '「' + m.emoji + ' ' + m.name + '」을(를) 가족에서 삭제할까요?\n' +
        '· 남긴 글·일정은 ‘나간 멤버’로 표시돼요.\n· 이 사람의 투표·전화수업·학습 기록은 함께 삭제되고, 담당자는 ‘미정’이 돼요.',
      confirmText: '삭제', danger: true
    });
    if (!ok) return;
    await adapter.deleteWhere('poll_votes', { voter_id: id });
    await adapter.deleteWhere('academy_schedules', { child_id: id });
    await adapter.deleteWhere('phone_classes', { child_id: id });
    await adapter.deleteWhere('math_progress', { child_id: id });
    await adapter.updateWhere('messages', { author_id: id }, { author_id: null });
    await adapter.updateWhere('events', { author_id: id }, { author_id: null });
    await adapter.updateWhere('chores', { assignee_id: id }, { assignee_id: null });
    await adapter.updateWhere('game_tasks', { assignee_id: id }, { assignee_id: null });
    await adapter.updateWhere('youtube_channels', { owner_id: id }, { owner_id: null });
    await adapter.remove('family_members', id);
    if (ui.studyFilter === id) ui.studyFilter = 'all';
    if (ui.ytFilter === id) ui.ytFilter = 'all';
    if (settings.currentMemberId === id) {
      settings.currentMemberId = null;
      saveSettings();
    }
    renderAll();
    toast('가족 구성원을 삭제했어요.');
    if (!getCurrentMember()) { await afterUnlock(); }
  }

  /* ---------- PIN ---------- */
  function openPinSetModal(titleText) {
    openFormModal({
      title: titleText || '🔒 가족 입장 잠금 켜기',
      submitLabel: '잠금 켜기',
      fieldsHTML:
        '<p class="form-lead">앱을 열 때 물어볼 <strong>숫자 PIN(4~6자리)</strong>을 정해 주세요. 가족끼리만 아는 번호로!</p>' +
        '<label class="field"><span class="field-label">새 PIN</span><input class="input pin-field" name="pin1" type="password" inputmode="numeric" maxlength="6" placeholder="예: 1234" required autocomplete="off"></label>' +
        '<label class="field"><span class="field-label">PIN 한 번 더</span><input class="input pin-field" name="pin2" type="password" inputmode="numeric" maxlength="6" placeholder="같은 번호를 한 번 더" required autocomplete="off"></label>' +
        '<p class="hint small">※ 간단한 가족용 잠금이에요. PIN을 잊으면 잠금 화면의 ‘PIN을 잊었어요’로 풀 수 있어요.</p>',
      onSubmit: async (fd) => {
        const p1 = String(fd.get('pin1') || '').trim();
        const p2 = String(fd.get('pin2') || '').trim();
        if (!/^\d{4,6}$/.test(p1)) { toast('PIN은 숫자 4~6자리로 정해 주세요.'); return false; }
        if (p1 !== p2) { toast('두 번 입력한 PIN이 서로 달라요.'); return false; }
        const salt = uid();
        settings.pinSalt = salt;
        settings.pinHash = hashPin(p1, salt);
        settings.pinEnabled = true;
        saveSettings();
        try { sessionStorage.setItem(SESSION_UNLOCK_KEY, '1'); } catch (e) { /* ignore */ }
        renderAll();
        toast('🔒 가족 잠금을 켰어요! 다음에 앱을 열 때 PIN을 물어봐요.', 'success');
      }
    });
  }

  async function togglePinSetting() {
    if (settings.pinEnabled) {
      const ok = await uiConfirm({ title: '잠금 끄기', message: '가족 입장 잠금(PIN)을 끌까요?\n끄면 앱을 열 때 비밀번호를 묻지 않아요.', confirmText: '잠금 끄기', danger: true });
      if (!ok) return;
      settings.pinEnabled = false; settings.pinHash = ''; settings.pinSalt = '';
      saveSettings();
      renderAll();
      toast('잠금을 껐어요.');
    } else {
      openPinSetModal('🔒 가족 입장 잠금 켜기');
    }
  }

  function isSessionUnlocked() {
    try { return sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1'; } catch (e) { return false; }
  }
  function showLockScreen() {
    const el = document.getElementById('lock-overlay');
    if (!el) return;
    el.classList.add('open');
    setTimeout(() => {
      const inp = document.getElementById('lock-input');
      if (inp) { inp.value = ''; try { inp.focus(); } catch (e) { /* ignore */ } }
    }, 120);
  }
  function hideLockScreen() {
    const el = document.getElementById('lock-overlay');
    if (el) el.classList.remove('open');
  }
  function lockNow() {
    try { sessionStorage.removeItem(SESSION_UNLOCK_KEY); } catch (e) { /* ignore */ }
    closeOverlay();
    showLockScreen();
  }

  function handleLockSubmit(e) {
    e.preventDefault();
    const input = document.getElementById('lock-input');
    const errEl = document.getElementById('lock-error');
    const val = input ? String(input.value || '').trim() : '';
    if (!/^\d{4,6}$/.test(val) || hashPin(val, settings.pinSalt) !== settings.pinHash) {
      if (errEl) errEl.textContent = 'PIN이 맞지 않아요. 다시 입력해 주세요.';
      const card = document.querySelector('.lock-card');
      if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
      if (input) { input.value = ''; input.focus(); }
      return;
    }
    if (errEl) errEl.textContent = '';
    if (input) input.value = '';
    try { sessionStorage.setItem(SESSION_UNLOCK_KEY, '1'); } catch (e2) { /* ignore */ }
    hideLockScreen();
    afterUnlock();
    toast('🔓 잠금이 풀렸어요!', 'success');
  }

  async function handleLockForgot() {
    const ok = await uiConfirm({
      title: 'PIN을 잊었어요',
      message: 'PIN 잠금을 끄고 앱을 열까요?\n가족끼리 정한 간단 잠금이니, 들어간 뒤 ⚙️ 설정에서 다시 켤 수 있어요.',
      confirmText: '잠금 끄고 열기'
    });
    if (!ok) return;
    settings.pinEnabled = false; settings.pinHash = ''; settings.pinSalt = '';
    saveSettings();
    try { sessionStorage.setItem(SESSION_UNLOCK_KEY, '1'); } catch (e) { /* ignore */ }
    hideLockScreen();
    afterUnlock();
    toast('잠금을 끄고 열었어요. 설정에서 다시 켤 수 있어요.');
  }

  /* ---------- 데이터 내보내기 / 초기화 ---------- */
  function exportJSON() {
    try {
      const data = Object.assign({ app: '우리 가족 허브', exportedAt: nowISO(), mode: mode, familyCode: FAMILY_CODE }, snapshotData());
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'family-hub-backup-' + todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 3000);
      toast('📤 백업 파일을 내려받았어요!', 'success');
    } catch (e) {
      console.error(e);
      toast('백업 파일을 만들지 못했어요.', 'error');
    }
  }

  async function resetToSample() {
    const ok = await uiConfirm({
      title: '🔄 예시 데이터로 되돌리기',
      message: '지금 있는 모든 내용이 지워지고\n처음 예시 상태(5인 가족 · 예시 채널 6개 · 예시 학습/게임 포함)로 돌아가요.\n계속할까요?',
      confirmText: '예시로 되돌리기', danger: true
    });
    if (!ok) return;
    await adapter.replaceAllWithSample();
    const first = state.family_members[0];
    if (first) { settings.currentMemberId = first.id; settings.onboarded = true; saveSettings(); }
    const now = new Date();
    ui.calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    ui.selectedDate = todayStr();
    ui.choreDate = todayStr();
    ui.studyDay = todayDayKey();
    ui.studyFilter = 'all';
    ui.ytFilter = 'all';
    hideWelcome();
    renderAll();
    toast('🔄 예시 데이터로 되돌렸어요!', 'success');
  }

  async function clearAllContent() {
    const ok = await uiConfirm({
      title: '🧹 내용만 모두 지우기',
      message: '채팅·일정·식당 투표·할 일·게임·유튜브·학습 내용을 모두 지워요.\n가족 구성원(이름·이모지·색상)과 설정은 그대로 남아요. 계속할까요?',
      confirmText: '모두 지우기', danger: true
    });
    if (!ok) return;
    await adapter.clearContent();
    renderAll();
    toast('내용을 모두 지웠어요. 새로 시작해 보세요!');
  }

  /* ---------- 첫 방문: 나는 누구? ---------- */
  function renderWelcomeMembers() {
    if (!dom.welcomeMembers) return;
    dom.welcomeMembers.innerHTML = state.family_members.map(m =>
      '<button type="button" class="welcome-member" data-welcome="' + escAttr(m.id) + '" style="--mc:' + escAttr(m.color) + '">' +
        '<span class="avatar welcome-avatar" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' +
        '<span class="wm-name">' + esc(m.name) + '</span>' +
      '</button>').join('');
  }
  function showWelcome() {
    if (!dom.welcomeOverlay) return;
    renderWelcomeMembers();
    dom.welcomeOverlay.classList.add('open');
  }
  function hideWelcome() {
    if (dom.welcomeOverlay) dom.welcomeOverlay.classList.remove('open');
  }
  function selectWelcomeMember(id) {
    if (!state.family_members.some(m => m.id === id)) return;
    settings.currentMemberId = id;
    settings.onboarded = true;
    saveSettings();
    hideWelcome();
    updateChatPlaceholder();
    renderAll();
    const m = memberOf(id);
    try { NOTIFY.syncPushMember(id); } catch (e) { /* ignore */ }
    toast(m.emoji + ' ' + m.name + ', 반가워요! 우리 가족 허브에 오신 걸 환영해요!', 'success');
  }

  function openMemberPicker() {
    const body = '<p class="sheet-lead">지금 누구로 사용할까요? 메시지·일정의 작성자로 표시돼요.</p>' +
      '<div class="pick-list">' + state.family_members.map(m =>
        '<button type="button" class="pick-row' + (settings.currentMemberId === m.id ? ' active' : '') + '" data-pick="' + escAttr(m.id) + '" style="--mc:' + escAttr(m.color) + '">' +
          '<span class="avatar" style="background:' + hexToRgba(m.color, 0.18) + '">' + esc(m.emoji) + '</span>' +
          '<span class="pick-name">' + esc(m.name) + '</span>' +
          (settings.currentMemberId === m.id ? '<span class="pick-check" aria-hidden="true">✓</span>' : '') +
        '</button>').join('') + '</div>';
    openSheet({
      title: '🙋 나는 누구?',
      className: 'pick-sheet',
      body: body,
      onMount(sheet) {
        $$('[data-pick]', sheet).forEach(btn => btn.addEventListener('click', () => {
          const id = btn.dataset.pick;
          closeOverlay();
          setCurrentMember(id);
        }));
      }
    });
  }

  async function afterUnlock() {
    const cur = getCurrentMember();
    if (!cur) showWelcome();
    else { hideWelcome(); updateChatPlaceholder(); }
    showView(ui.settingsOpen ? 'settings' : ui.tab);
    renderAll();
    if (ui.tab === 'chat' && cur) requestAnimationFrame(scrollChatToBottom);
    if (ui.tab === 'ai' && cur) requestAnimationFrame(scrollAIMessages);
  }

  /* ===================================================================
     18. 액션 맵 (data-action)
     =================================================================== */
  const ACTIONS = {
    'close-sheet': () => closeOverlay(),
    'close-settings': () => closeSettings(),

    /* 채팅 */
    'unpin': (el) => togglePinMessage(el.dataset.id),
    'msg-menu': (el) => openMessageMenu(el.dataset.id),
    'emoji-toggle': () => toggleEmojiPicker(),
    'emoji-close': () => toggleEmojiPicker(false),
    'emoji-tab': (el) => { ui.emojiTab = el.dataset.tab || 'recent'; renderEmojiPicker(); },
    'emoji-pick': (el) => pickEmoji(el.dataset.emoji),
    'attach-menu-toggle': () => toggleAttachMenu(),
    'attach-image': () => { toggleAttachMenu(false); if (dom.chatImageInput) dom.chatImageInput.click(); },
    'attach-file': () => { toggleAttachMenu(false); if (dom.chatFileInput) dom.chatFileInput.click(); },
    'attach-remove': () => clearComposerAttachment(),
    'open-lightbox': (el) => openLightbox(el.dataset.url, el.dataset.name),
    'lightbox-close': () => closeLightbox(),
    'lightbox-save': () => { if (ui.lightbox) downloadMedia(ui.lightbox.url, ui.lightbox.name); },
    'download-attachment': (el) => downloadMedia(el.dataset.url, el.dataset.name),

    /* 일정 */
    'cal-prev': () => shiftCalMonth(-1),
    'cal-next': () => shiftCalMonth(1),
    'cal-today': () => { const n = new Date(); ui.calMonth = new Date(n.getFullYear(), n.getMonth(), 1); ui.selectedDate = todayStr(); renderAll(); },
    'select-date': (el) => { ui.selectedDate = el.dataset.date; renderAll(); },
    'goto-date': (el) => { const ds = el.dataset.date; ui.selectedDate = ds; const d = fromDateStr(ds); ui.calMonth = new Date(d.getFullYear(), d.getMonth(), 1); renderAll(); },
    'add-event': () => openEventModal(null),
    'edit-event': (el) => { const ev = state.events.find(e => e.id === el.dataset.id); if (ev) openEventModal(ev); },
    'delete-event': (el) => deleteEvent(el.dataset.id),

    /* 식당 투표 */
    'new-poll': () => openPollModal(),
    'poll-menu': (el) => openPollMenu(el.dataset.id),
    'add-option': (el) => openOptionModal(el.dataset.poll, null),
    'edit-option': (el) => { const o = state.poll_options.find(x => x.id === el.dataset.id); if (o) openOptionModal(o.poll_id, o); },
    'delete-option': (el) => deleteOption(el.dataset.id),
    'vote': (el) => votePoll(el.dataset.poll, el.dataset.option),
    'close-poll': (el) => closePoll(el.dataset.id),
    'reopen-poll': (el) => reopenPoll(el.dataset.id),
    'delete-poll': (el) => deletePoll(el.dataset.id),

    /* 할 일 */
    'chore-prev': () => { ui.choreDate = addDaysStr(ui.choreDate || todayStr(), -1); renderChores(); },
    'chore-next': () => { ui.choreDate = addDaysStr(ui.choreDate || todayStr(), 1); renderChores(); },
    'chore-today': () => { ui.choreDate = todayStr(); renderChores(); },
    'add-chore': () => openChoreModal(null),
    'edit-chore': (el) => { const c = state.chores.find(x => x.id === el.dataset.id); if (c) openChoreModal(c); },
    'delete-chore': (el) => deleteChore(el.dataset.id),
    'toggle-chore': (el) => toggleChore(el.dataset.id),
    'pick-assignee': (el) => openAssigneePicker(el.dataset.id),
    'random-chores': () => randomAssignChores(),

    /* 게임 */
    'add-game': (el) => openGameModal(null, el.dataset.status || 'idea'),
    'edit-game': (el) => { const g = state.game_tasks.find(x => x.id === el.dataset.id); if (g) openGameModal(g, g.status); },
    'advance-game': (el) => advanceGame(el.dataset.id),
    'delete-game': (el) => deleteGame(el.dataset.id),

    /* 유튜브 */
    'add-channel': () => openChannelModal(null),
    'edit-channel': (el) => { const c = state.youtube_channels.find(x => x.id === el.dataset.id); if (c) openChannelModal(c); },
    'delete-channel': (el) => deleteChannel(el.dataset.id),
    'yt-save-quick': (el) => saveQuickYt(el.dataset.id),
    'yt-refresh': (el) => {
      if (el.dataset.busy === '1') return;
      el.dataset.busy = '1';
      const orig = el.textContent;
      el.textContent = '⏳';
      el.disabled = true;
      return refreshYoutubeChannel(el.dataset.id).finally(() => {
        if (document.body.contains(el)) { el.disabled = false; el.textContent = orig; delete el.dataset.busy; }
      });
    },
    'yt-refresh-all': (el) => refreshAllYoutubeChannels(el),
    'yt-autofill': (el) => autofillChannelModal(el),
    'yt-basis': (el) => { settings.ytBasis = el.dataset.basis || 'auto'; saveSettings(); renderYoutube(); },
    'yt-filter': (el) => { ui.ytFilter = el.dataset.id || 'all'; renderYoutube(); },

    /* 학습 */
    'study-filter': (el) => { ui.studyFilter = el.dataset.id || 'all'; renderStudy(); },
    'study-day': (el) => { ui.studyDay = el.dataset.day; renderStudy(); },
    'add-academy': () => openAcademyModal(null),
    'edit-academy': (el) => { const a = state.academy_schedules.find(x => x.id === el.dataset.id); if (a) openAcademyModal(a); },
    'delete-academy': (el) => deleteAcademy(el.dataset.id),
    'add-phone': () => openPhoneModal(null),
    'edit-phone': (el) => { const p = state.phone_classes.find(x => x.id === el.dataset.id); if (p) openPhoneModal(p); },
    'delete-phone': (el) => deletePhone(el.dataset.id),
    'toggle-phone-done': (el) => togglePhoneDone(el.dataset.id),
    'add-book': () => openBookModal(null),
    'edit-book': (el) => { const b = state.math_progress.find(x => x.id === el.dataset.id); if (b) openBookModal(b); },
    'delete-book': (el) => deleteBook(el.dataset.id),
    'toggle-unit': (el) => toggleUnit(el.dataset.book, el.dataset.unit),
    'delete-unit': (el) => deleteUnit(el.dataset.book, el.dataset.unit),

    /* AI */
    'ai-chip': (el) => sendAIMessage(el.dataset.q),
    'ai-clear': () => clearAiChat(),

    /* 설정 */
    'add-member': () => openMemberModal(null),
    'edit-member': (el) => { const m = state.family_members.find(x => x.id === el.dataset.id); if (m) openMemberModal(m); },
    'delete-member': (el) => deleteMember(el.dataset.id),
    'switch-member': (el) => setCurrentMember(el.dataset.id),
    'toggle-pin': () => togglePinSetting(),
    'change-pin': () => openPinSetModal('🔑 새 PIN 정하기'),
    'lock-now': () => lockNow(),

    /* 알림 */
    'toggle-notify-sound': () => {
      settings.notifySound = settings.notifySound === false;
      saveSettings();
      if (settings.notifySound) NOTIFY.play(true);
      renderSettings();
    },
    'toggle-notify-target': (el) => {
      const keyMap = { chat: 'notifyChat', chore: 'notifyChore', poll: 'notifyPoll' };
      const k = keyMap[el.dataset.kind];
      if (!k) return;
      settings[k] = settings[k] === false;
      saveSettings();
      renderSettings();
    },
    'pick-sound': (el) => {
      const key = el.dataset.sound;
      if (!NOTIFY_SOUNDS[key]) return;
      settings.notifySoundChoice = key;
      saveSettings();
      renderSettings();
      NOTIFY.play(true, key);
      toast('🔔 알림음을 ‘' + NOTIFY_SOUNDS[key].label + '’로 골랐어요.', 'success');
    },
    'notify-test-sound': () => {
      NOTIFY.test();
      toast('🔔 알림음 테스트 완료', 'success');
    },
    'enable-push': () => NOTIFY.enablePush(),

    'export-json': () => exportJSON(),
    'reset-sample': () => resetToSample(),
    'clear-content': () => clearAllContent()
  };

  /* ===================================================================
     19. 정적 요소 캐시 · 이벤트 연결
     =================================================================== */
  function cacheDom() {
    const ids = ['app', 'header-date', 'btn-user', 'header-avatar', 'header-user-name', 'btn-settings',
      'desktop-tabs', 'mobile-tabs', 'app-main', 'pinned-bar', 'chat-list', 'chat-form', 'chat-input', 'chat-send',
      'chat-attach-btn', 'chat-emoji-btn', 'chat-image-input', 'chat-file-input', 'emoji-picker', 'emoji-tabs', 'emoji-grid',
      'attach-menu', 'composer-attach', 'media-lightbox', 'lightbox-img', 'lightbox-name',
      'cal-title', 'cal-grid', 'agenda-title', 'agenda-list', 'upcoming-list', 'polls-list',
      'chore-date-label', 'chore-today-btn', 'chore-summary', 'chore-list',
      'games-summary', 'games-board', 'yt-summary', 'yt-filter', 'yt-basis', 'yt-list',
      'study-filter', 'study-body', 'ai-badge', 'ai-tts-toggle', 'ai-stop-tts', 'ai-hint', 'ai-messages', 'ai-form', 'ai-mic', 'ai-input', 'ai-send',
      'ai-quota-bar', 'ai-quota-label', 'ai-quota-count', 'ai-quota-fill',
      'settings-body', 'welcome-overlay', 'welcome-members', 'lock-overlay', 'lock-form', 'lock-input', 'lock-error', 'lock-forgot', 'overlay-root', 'toast-root'];
    ids.forEach(id => {
      dom[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = document.getElementById(id);
    });
    dom.btnSettings = document.getElementById('btn-settings');
    dom.welcomeOverlay = document.getElementById('welcome-overlay');
    dom.lockOverlay = document.getElementById('lock-overlay');
    dom.overlayRoot = document.getElementById('overlay-root');
    dom.app = document.getElementById('app');
  }

  function bindStaticEvents() {
    if (dom.btnUser) dom.btnUser.addEventListener('click', openMemberPicker);
    if (dom.btnSettings) dom.btnSettings.addEventListener('click', toggleSettings);

    /* 알림음 자동재생 잠금 해제 — 첫 탭·클릭·키 입력 때 조용히 준비해 둬요 */
    ['pointerdown', 'touchstart', 'keydown'].forEach((evt) => {
      document.addEventListener(evt, () => NOTIFY.unlock(), { capture: true, passive: true });
    });

    /* 안드로이드 Chrome은 백그라운드에서 탭의 WebSocket을 끊고 오디오를 잠재워요.
       화면에 다시 돌아오면: ① 오디오 컨텍스트를 resume ② 끊긴 실시간 채널을 다시 연결+최신 데이터 동기화 */
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      try { NOTIFY.unlock(); } catch (e) { /* ignore */ }
      try {
        if (adapter && typeof adapter.resync === 'function') Promise.resolve(adapter.resync()).catch(() => {});
      } catch (e) { /* ignore */ }
      if (ui.tab === 'ai' && !ui.settingsOpen) refreshAiUsage();
    });

    /* 채팅 입력 */
    if (dom.chatForm) {
      dom.chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        Promise.resolve(sendMessage()).catch(handleAsyncError);
      });
    }
    if (dom.chatInput) {
      dom.chatInput.addEventListener('input', () => autoGrow(dom.chatInput, 120));
      dom.chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          Promise.resolve(sendMessage()).catch(handleAsyncError);
        }
      });
    }
    /* 채팅 첨부(사진 · 파일) 선택 */
    if (dom.chatImageInput) {
      dom.chatImageInput.addEventListener('change', () => {
        const f = dom.chatImageInput.files && dom.chatImageInput.files[0];
        try { dom.chatImageInput.value = ''; } catch (e) { /* ignore */ }
        if (f) Promise.resolve(applyImageFile(f)).catch(handleAsyncError);
      });
    }
    if (dom.chatFileInput) {
      dom.chatFileInput.addEventListener('change', () => {
        const f = dom.chatFileInput.files && dom.chatFileInput.files[0];
        try { dom.chatFileInput.value = ''; } catch (e) { /* ignore */ }
        if (f) applyAnyFile(f);
      });
    }
    /* 바깥 클릭으로 첨부 메뉴 · 이모지 피커 닫기 */
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (ui.attachOpen && !t.closest('#attach-menu') && !t.closest('#chat-attach-btn')) toggleAttachMenu(false);
      if (ui.emojiOpen && !t.closest('#emoji-picker') && !t.closest('#chat-emoji-btn')) toggleEmojiPicker(false);
    });

    /* AI 입력 / 마이크 / TTS */
    if (dom.aiForm) {
      dom.aiForm.addEventListener('submit', (e) => {
        e.preventDefault();
        Promise.resolve(sendAIMessage()).catch(handleAsyncError);
      });
    }
    if (dom.aiInput) {
      dom.aiInput.addEventListener('input', () => autoGrow(dom.aiInput, 110));
      dom.aiInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          Promise.resolve(sendAIMessage()).catch(handleAsyncError);
        }
      });
    }
    if (dom.aiMic) dom.aiMic.addEventListener('click', toggleVoiceInput);
    if (dom.aiTtsToggle) dom.aiTtsToggle.addEventListener('click', toggleTTS);
    if (dom.aiStopTts) dom.aiStopTts.addEventListener('click', stopSpeaking);
    if (dom.aiQuotaBar) dom.aiQuotaBar.addEventListener('click', showAiQuotaInfo);

    /* 잠금 화면 */
    if (dom.lockForm) dom.lockForm.addEventListener('submit', handleLockSubmit);
    if (dom.lockForgot) dom.lockForgot.addEventListener('click', () => { Promise.resolve(handleLockForgot()).catch(handleAsyncError); });

    /* 첫 방문 멤버 선택 */
    if (dom.welcomeMembers) {
      dom.welcomeMembers.addEventListener('click', (e) => {
        const b = e.target.closest('[data-welcome]');
        if (b) selectWelcomeMember(b.dataset.welcome);
      });
    }

    /* 전역 클릭 위임: data-action */
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (action === 'close-sheet') { e.preventDefault(); closeOverlay(); return; }
      const fn = ACTIONS[action];
      if (!fn) return;
      e.preventDefault();
      try {
        const r = fn(el, e);
        if (r && typeof r.catch === 'function') r.catch(handleAsyncError);
      } catch (err) { handleAsyncError(err); }
    });

    /* 수학 단원 추가 폼 (동적 폼) */
    document.addEventListener('submit', (e) => {
      const form = e.target.closest ? e.target.closest('[data-unit-form]') : null;
      if (!form) return;
      e.preventDefault();
      const bookId = form.dataset.book;
      const input = form.querySelector('input[name="unitTitle"]');
      const title = input ? String(input.value || '').trim() : '';
      if (!title) { if (input) input.focus(); return; }
      const book = state.math_progress.find(b => b.id === bookId);
      if (!book) return;
      const units = (Array.isArray(book.units) ? book.units : []).slice();
      units.push({ id: uid(), title: title.slice(0, 40), done: false });
      Promise.resolve()
        .then(() => adapter.update('math_progress', bookId, { units: units }))
        .then(() => {
          renderAll();
          const next = document.querySelector('[data-unit-form][data-book="' + bookId + '"] input');
          if (next) next.focus();
        })
        .catch(handleAsyncError);
    });

    /* 유튜브 빠른 수정: Enter → 저장 */
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const inp = e.target.closest ? e.target.closest('[data-yt-quick]') : null;
      if (!inp) return;
      e.preventDefault();
      const card = inp.closest('.yt-card');
      if (card) Promise.resolve(saveQuickYt(card.dataset.id)).catch(handleAsyncError);
    });

    /* ESC: 라이트박스 / 시트 닫기 / 설정 닫기 */
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (dom.mediaLightbox && !dom.mediaLightbox.hidden) { closeLightbox(); return; }
      const root = document.getElementById('overlay-root');
      if (root && root.classList.contains('open')) { closeOverlay(); return; }
      if (ui.emojiOpen) { toggleEmojiPicker(false); return; }
      if (ui.attachOpen) { toggleAttachMenu(false); return; }
      if (ui.settingsOpen) closeSettings();
    });
  }

  /* ===================================================================
     20. 시작 (boot)
     =================================================================== */
  function initDates() {
    const now = new Date();
    ui.calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    ui.selectedDate = todayStr();
    ui.choreDate = todayStr();
    ui.studyDay = todayDayKey();
  }

  async function boot() {
    cacheDom();
    buildTabs();
    bindStaticEvents();
    initDates();
    speechSupported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    try { if (isTtsSupported()) window.speechSynthesis.getVoices(); } catch (e) { /* ignore */ }

    await initAdapter();
    await ensureMembersExist();

    if (settings.lastTab && TABS.some(t => t.id === settings.lastTab)) ui.tab = settings.lastTab;
    else ui.tab = 'chat';
    showView(ui.tab);
    renderAll();
    if (ui.tab === 'ai') refreshAiUsage();
    NOTIFY.init();   // 알림음 파일 확인 + 서비스 워커(sw.js) 등록 (file://·http 에서는 조용히 건너뜀)

    if (settings.pinEnabled && !isSessionUnlocked()) {
      showLockScreen();
    } else {
      await afterUnlock();
    }
    if (ui.bootWarning) toast(ui.bootWarning, 'long');
  }

  /* 콘솔·자동 점검용: FamilyHubNotify.simulate('chat' | 'chore' | 'poll') 로 알림을 미리 울려 볼 수 있어요 */
  window.FamilyHubNotify = {
    state: () => NOTIFY.state(),
    play: (force) => NOTIFY.play(force !== false),
    test: () => NOTIFY.test(),
    notify: (opts) => NOTIFY.notify(opts || {}),
    registerSW: () => NOTIFY.registerSW(),
    enablePush: () => NOTIFY.enablePush(),
    simulate: (kind) => {
      const me = getCurrentMember();
      const other = state.family_members.find((m) => !me || m.id !== me.id) || { id: '__other', name: '가족', emoji: '🙂' };
      if (kind === 'chore') {
        notifyIncomingChore({ id: 'sim-chore', title: '설거지 하기', assignee_id: me ? me.id : '__me', due_date: todayStr(), done: false });
      } else if (kind === 'poll') {
        notifyIncomingPoll({ id: 'sim-poll', title: '오늘 저녁 메뉴 뭐 먹지?', status: 'open' });
      } else {
        notifyIncomingMessage({ id: 'sim-msg', author_id: other.id, text: '엄마! 나 도착했어 🏃', pinned: false });
      }
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { boot().catch(handleAsyncError); });
  else boot().catch(handleAsyncError);

})();
