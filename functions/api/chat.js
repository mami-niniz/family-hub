/* =====================================================================
   우리 집 AI · Cloudflare Pages Function  (POST /api/chat)
   ---------------------------------------------------------------------
   · 파일 위치: functions/api/chat.js  →  배포하면 자동으로  /api/chat  주소가 돼요.
   · Gemini API 키는 Cloudflare Pages > Settings > Environment variables 의
     GEMINI_API_KEY 에만 넣으세요. (프론트엔드 config.js 에는 절대 넣지 않습니다!)
   · 모델: context.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
   · 실시간 검색: Gemini google_search 그라운딩을 먼저 시도하고, 무료 등급에서
     400/403/429 등으로 막히면 도구 없이 자동 폴백(10분간은 곧장 일반 호출).
   · 실시간 날씨: 질문에 날씨 키워드가 있으면 Open-Meteo(무료·무인증)에서
     현재 기온·체감·하늘 상태·오늘/내일 최저·최고·강수확률을 조회해 함께 넣어 줍니다.
   · Vercel용 api/chat.js 와 같은 프록시 로직·시스템 프롬프트를 씁니다.
   · 실제 배포 없이 로컬 파일/localhost 에서는 프론트(app.js)가 이 함수를 부르지 않고
     가족 데이터를 직접 계산한 "체험(데모) 모드" 답변을 돌려줘요.
   ===================================================================== */

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_CONTEXT_CHARS = 14000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 1500;

/* ---- 일일 사용량(한도) 그래프 ----
   · Gemini 무료 등급 기준 하루 500회(RPD). 매일 태평양 자정(= 한국 17:00, 서머타임 땐 16:00)에 리셋.
   · 가족 모두가 같은 카운터(ai_usage_daily)를 함께 씁니다. (Supabase REST · 공개 publishable 키만 사용)
   · env.SUPABASE_URL / env.SUPABASE_ANON_KEY 가 있으면 그 값을 먼저 쓰고, 없으면 config.js 와 같은 공개 값으로 폴백. */
const DEFAULT_DAILY_LIMIT = 500;
const DEFAULT_FAMILY_CODE = 'byun-family-2026';
const FALLBACK_SUPABASE_URL = 'https://ybypgubqnanjrjopfrke.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable_mwvQqx8toM9bJkxAR0lGWQ_ZGXue7Qc';
const USAGE_TABLE = 'ai_usage_daily';

/* 무료 등급에서 google_search 그라운딩이 막혔을 때 잠시 재시도를 쉬는 시간 */
const GROUNDING_COOLDOWN_MS = 10 * 60 * 1000;
let groundingCooldownUntil = 0;

/* 아이들도 함께 쓰는 가족 도우미 — 안전하고 다정한 말투 지침 */
const SAFE_FAMILY_TONE = `너는 '우리 집 AI'야. 부모와 아이들(초등학생 포함)이 함께 쓰는 가족 허브 앱의 다정한 도우미야.

[말투와 안전 규칙]
1. 초등학생도 함께 읽으니 쉬운 한국어로, 짧고 다정하게(보통 3~8줄, 필요하면 '•' 목록) 답해.
2. 욕설·비속어, 무섭거나 폭력적인 내용, 성인 주제, 술·담배·도박, 위험한 행동(불·칼·약·높은 곳 등)은 정중히 거절하고 안전한 이야기로 돌려줘.
3. 주소·전화번호·학교 이름·비밀번호·계좌 등 개인정보를 묻거나 알려 달라는 요청에는 답하지 말고, 가족에게 직접 물어보라고 부드럽게 말해.
4. 다른 사람(친구·선생님 등)을 놀리거나 흉보는 말은 하지 말고, 따뜻하고 존중하는 말투를 써.
5. 질문의 종류에 따라 근거를 나눠서 답해.
   - 가족 일정·할 일·가족 구성원·학습·유튜브·게임처럼 '우리 집'에 관한 질문은 [우리 집 데이터]에 적힌 사실만 근거로 답하고, 거기에 없는 내용은 지어내지 마. 모르면 "우리 집 데이터에는 그 내용이 없어"라고 솔직히 말해.
   - 일반 질문(상식·공부·요리·메뉴 추천·날씨·실시간 정보 등)은 [우리 집 데이터]와 상관없이 아는 만큼 친절하고 정확하게 답해. 절대 "우리 집 데이터만 볼 수 있어"라고 거절하지 마.
   - 날씨를 물으면 [실시간 날씨 데이터]가 있을 때 그 수치(현재 기온·체감온도·하늘 상태·오늘 최저/최고 기온·강수확률)를 그대로 근거로 답해. 그 데이터에 없는 날짜·시간대(예: 주말, 다음 주)는 확인할 수 없다고 솔직히 말해.
   - [검색 결과]가 함께 주어지면 그 내용을 근거로 답해.
6. 데이터에 없는 새로운 것을 제안할 때는 꼭 "예시 아이디어"라고 알려 줘.
7. 마크다운 기호(*, #, **)는 쓰지 말고, 일반 문장과 '•', '-', 이모지 정도만 써.
8. 가족 구성원 이름은 데이터에 있는 이름(예: 엄마, 아빠, 첫째, 둘째, 셋째 등)을 그대로 써.
9. 수익화 기준을 설명할 때는 이 기준을 써: 1단계(팬 펀딩·쇼핑 등) = 구독자 500명 + 최근 90일 업로드 3개 + (최근 1년 시청시간 3,000시간 또는 최근 90일 쇼츠 300만 회) / 2단계(광고 수익) = 구독자 1,000명 + (최근 1년 시청시간 4,000시간 또는 최근 90일 쇼츠 1,000만 회).
10. 시청시간·쇼츠 조회수·업로드 수는 YouTube Studio에서 확인해 직접 입력하는 값이라고 필요할 때 알려 줘.
11. 답변 마지막에 질문자가 더 물어보기 좋은 짧은 후속 질문을 1개(또는 하지 않아도 됨) 덧붙여도 좋아.`;

/* ---------------- 실시간 날씨 (Open-Meteo · 무료·무인증) ---------------- */
const WEATHER_KEYWORDS = ['날씨', '기온', '비 와', '비와', '비 오', '비오', '눈 와', '눈와', '눈 오', '눈오', '미세먼지', '초미세먼지', '황사', '대기질', '공기질', '우산', '추워', '추운', '춥다', '더워', '더운', '덥다', '태풍', '장마', '한파', '폭염', '폭설', 'weather'];
const AIR_KEYWORDS = ['미세먼지', '초미세먼지', '황사', '대기질', '공기질', 'aqi'];
const DEFAULT_PLACE = { name: '서울', lat: 37.5665, lon: 126.9780 };

/* 한국 주요 도시 (기본 좌표) — 질문에 도시 이름이 있으면 여기서 먼저 찾아요 */
const WEATHER_PLACES = [
  ['서울', 37.5665, 126.9780], ['부산', 35.1796, 129.0756], ['대구', 35.8714, 128.6014], ['인천', 37.4563, 126.7052],
  ['광주', 35.1595, 126.8526], ['대전', 36.3504, 127.3845], ['울산', 35.5384, 129.3114], ['세종', 36.4800, 127.2890],
  ['수원', 37.2636, 127.0286], ['용인', 37.2411, 127.1776], ['고양', 37.6584, 126.8320], ['성남', 37.4200, 127.1265],
  ['부천', 37.5034, 126.7660], ['안산', 37.3219, 126.8309], ['안양', 37.3943, 126.9568], ['화성', 37.1995, 126.8314],
  ['평택', 36.9920, 127.1129], ['시흥', 37.3800, 126.8027], ['김포', 37.6153, 126.7156], ['광명', 37.4786, 126.8644],
  ['군포', 37.3617, 126.9352], ['의왕', 37.3446, 126.9683], ['과천', 37.4292, 126.9876], ['구로', 37.4954, 126.8874],
  ['의정부', 37.7380, 127.0337], ['남양주', 37.6360, 127.2165], ['하남', 37.5393, 127.2148], ['파주', 37.7600, 126.7800],
  ['포천', 37.8949, 127.2003], ['이천', 37.2720, 127.4350], ['여주', 37.2980, 127.6370], ['양평', 37.4917, 127.4876],
  ['가평', 37.8315, 127.5095], ['제주', 33.4996, 126.5312], ['서귀포', 33.2539, 126.5594], ['춘천', 37.8813, 127.7300],
  ['원주', 37.3422, 127.9202], ['강릉', 37.7519, 128.8761], ['속초', 38.2070, 128.5918], ['동해', 37.5244, 129.1143],
  ['삼척', 37.4499, 129.1652], ['태백', 37.1640, 128.9856], ['정선', 37.3806, 128.6607], ['영월', 37.1837, 128.4617],
  ['평창', 37.3705, 128.3900], ['인제', 38.0697, 128.1707], ['양양', 38.0754, 128.6190], ['홍천', 37.6970, 127.8887],
  ['전주', 35.8242, 127.1480], ['군산', 35.9676, 126.7368], ['익산', 35.9483, 126.9576], ['정읍', 35.5699, 126.8559],
  ['남원', 35.4164, 127.3905], ['김제', 35.8036, 126.8809], ['청주', 36.6424, 127.4890], ['충주', 36.9910, 127.9259],
  ['제천', 37.1326, 128.1910], ['천안', 36.8151, 127.1139], ['아산', 36.7898, 127.0018], ['서산', 36.7849, 126.4503],
  ['당진', 36.8931, 126.6280], ['보령', 36.3333, 126.6128], ['공주', 36.4465, 127.1189], ['논산', 36.1870, 127.0987],
  ['홍성', 36.6014, 126.6608], ['창원', 35.2281, 128.6811], ['진주', 35.1800, 128.1076], ['김해', 35.2285, 128.8894],
  ['양산', 35.3350, 129.0370], ['거제', 34.8800, 128.6214], ['통영', 34.8544, 128.4333], ['포항', 36.0190, 129.3435],
  ['경주', 35.8562, 129.2247], ['구미', 36.1195, 128.3446], ['안동', 36.5684, 128.7294], ['여수', 34.7604, 127.6622],
  ['순천', 34.9506, 127.4872], ['목포', 34.8118, 126.3922], ['광양', 34.9407, 127.6959], ['나주', 35.0158, 126.7108],
  ['해남', 34.5734, 126.5989], ['완도', 34.3109, 126.7550], ['도쿄', 35.6762, 139.6503], ['오사카', 34.6937, 135.5023],
  ['후쿠오카', 33.5904, 130.4017], ['삿포로', 43.0618, 141.3545], ['오키나와', 26.2124, 127.6809], ['다낭', 16.0544, 108.2022],
  ['하노이', 21.0278, 105.8342], ['방콕', 13.7563, 100.5018], ['싱가포르', 1.3521, 103.8198], ['세부', 10.3157, 123.8854],
  ['베이징', 39.9042, 116.4074], ['상하이', 31.2304, 121.4737], ['홍콩', 22.3193, 114.1694], ['타이베이', 25.0330, 121.5654],
  ['뉴욕', 40.7128, -74.0060], ['로스앤젤레스', 34.0522, -118.2437], ['런던', 51.5074, -0.1278], ['파리', 48.8566, 2.3522],
  ['시드니', -33.8688, 151.2093], ['괌', 13.4443, 144.7937], ['사이판', 15.1778, 145.7509], ['하와이', 21.3069, -157.8583]
];
const WEATHER_PLACES_SORTED = WEATHER_PLACES.slice().sort((a, b) => b[0].length - a[0].length);

const WMO_KO = {
  0: '맑음', 1: '대체로 맑음', 2: '구름 조금', 3: '흐림', 45: '안개', 48: '서리 안개',
  51: '약한 이슬비', 53: '이슬비', 55: '짙은 이슬비', 56: '어는 이슬비', 57: '어는 이슬비',
  61: '약한 비', 63: '비', 65: '강한 비', 66: '어는 비', 67: '어는 비',
  71: '약한 눈', 73: '눈', 75: '많은 눈', 77: '눈 알갱이', 80: '약한 소나기', 81: '소나기', 82: '강한 소나기',
  85: '약한 눈 소나기', 86: '많은 눈 소나기', 95: '천둥번개', 96: '천둥번개·우박', 99: '강한 천둥번개·우박'
};

function pm10Grade(v) {
  if (typeof v !== 'number') return '';
  return v <= 30 ? '좋음' : v <= 80 ? '보통' : v <= 150 ? '나쁨' : '매우 나쁨';
}
function pm25Grade(v) {
  if (typeof v !== 'number') return '';
  return v <= 15 ? '좋음' : v <= 35 ? '보통' : v <= 75 ? '나쁨' : '매우 나쁨';
}

async function fetchJsonWithTimeout(url, timeoutMs) {
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) { /* ignore */ } }, timeoutMs) : null;
  try {
    const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!resp.ok) return null;
    return await resp.json();
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function findPlace(question) {
  const q = String(question || '');
  const lower = q.toLowerCase();
  for (const [name, lat, lon] of WEATHER_PLACES_SORTED) {
    if (q.includes(name) || lower.includes(name.toLowerCase())) return { name: name, lat: lat, lon: lon };
  }
  return null;
}

function guessCityToken(question) {
  const q = String(question || '');
  const STOP = new Set(['오늘', '내일', '모레', '지금', '요즘', '이번', '다음', '주말', '아침', '점심', '저녁', '밤', '낮', '날씨', '기온', '어때', '어떄', '어때요', '알려줘', '알려', '주세요', '비', '눈', '우산', '미세먼지', '초미세먼지', '황사', '최고', '최저', '현재', '우리', '동네', '지역', '한국', '오전', '오후', '강수', '확률', '강수확률', '체감', '온도', '습도', '바람', 'weather', 'forecast', 'today', 'tomorrow', 'now']);
  const tokens = q.split(/[\s,.?!~()\[\]{}"'·…]+/).filter(Boolean);
  for (const raw of tokens) {
    let t = raw.replace(/(?:은|는|이|가|을|를|의|에|도|만|과|와|로|으로|에서|부터|까지)$/, '');
    t = t.replace(/(?:시|군|구)$/, '');
    if (t.length < 2 || STOP.has(t)) continue;
    if (/^[가-힣]{2,6}$/.test(t)) return t;
  }
  for (const raw of tokens) {
    if (/^[A-Za-z][A-Za-z'-]{2,19}$/.test(raw) && !STOP.has(raw.toLowerCase())) return raw;
  }
  return '';
}

async function geocodeCity(name) {
  const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(name) + '&count=5&language=ko&format=json';
  const data = await fetchJsonWithTimeout(url, 2500);
  const list = (data && Array.isArray(data.results)) ? data.results : [];
  const valid = list.filter((r) => r && typeof r.latitude === 'number' && typeof r.longitude === 'number');
  if (!valid.length) return null;
  const towns = valid.filter((r) => /^PPL/.test(String(r.feature_code || '')));
  const pool = towns.length ? towns : valid;
  pool.sort((a, b) => (Number(b.population) || 0) - (Number(a.population) || 0));
  const r = pool[0];
  return { name: String(r.name || name), lat: r.latitude, lon: r.longitude };
}

function weatherSummaryText(fc, aq, place) {
  const cur = (fc && fc.current) || {};
  const d = (fc && fc.daily) || {};
  const num = (v, unit) => (typeof v === 'number' ? (Math.round(v * 10) / 10) + unit : '정보 없음');
  const label = (code) => (WMO_KO[code] || ('날씨 코드 ' + code));
  const lines = [];
  lines.push('[실시간 날씨 데이터] 출처 Open-Meteo 실측 · 기준 지역: ' + place.name + ' (위도 ' + place.lat.toFixed(2) + ', 경도 ' + place.lon.toFixed(2) + ') · 관측 시각 ' + (cur.time || '알 수 없음') + ' (한국시간)');
  lines.push('• 현재: 기온 ' + num(cur.temperature_2m, '°C') + ', 체감온도 ' + num(cur.apparent_temperature, '°C') + ', 하늘 ' + label(cur.weather_code) + ', 습도 ' + (cur.relative_humidity_2m != null ? cur.relative_humidity_2m + '%' : '정보 없음') + ', 바람 ' + (cur.wind_speed_10m != null ? cur.wind_speed_10m + 'km/h' : '정보 없음') + ', 지금 강수 ' + num(cur.precipitation, 'mm'));
  const times = Array.isArray(d.time) ? d.time : [];
  for (let i = 0; i < Math.min(times.length, 2); i++) {
    const tag = i === 0 ? '오늘' : '내일';
    const tmax = d.temperature_2m_max ? d.temperature_2m_max[i] : null;
    const tmin = d.temperature_2m_min ? d.temperature_2m_min[i] : null;
    const prob = d.precipitation_probability_max ? d.precipitation_probability_max[i] : null;
    const sum = d.precipitation_sum ? d.precipitation_sum[i] : null;
    const code = d.weather_code ? d.weather_code[i] : null;
    lines.push('• ' + tag + '(' + times[i] + '): 최저 ' + num(tmin, '°C') + ' / 최고 ' + num(tmax, '°C') + ', 하늘 ' + label(code) + ', 최대 강수확률 ' + (prob != null ? prob + '%' : '정보 없음') + ', 예상 강수량 ' + num(sum, 'mm'));
  }
  if (aq && aq.current && (typeof aq.current.pm10 === 'number' || typeof aq.current.pm2_5 === 'number')) {
    const a = aq.current;
    lines.push('• 대기질(' + (a.time || '현재') + '): 미세먼지 PM10 ' + a.pm10 + '㎍/㎥(' + pm10Grade(a.pm10) + '), 초미세먼지 PM2.5 ' + a.pm2_5 + '㎍/㎥(' + pm25Grade(a.pm2_5) + ')' + (typeof a.european_aqi === 'number' ? ', 유럽 AQI ' + a.european_aqi : ''));
  }
  lines.push('위 수치는 방금 조회한 실측값이야. 날씨 질문에는 이 값을 그대로 근거로 답하고, 여기에 없는 날짜·시간대(예: 주말, 다음 주)는 확인할 수 없다고 말해.');
  return lines.join('\n');
}

async function getWeatherText(question) {
  const q = String(question || '');
  if (!q) return null;
  const lower = q.toLowerCase();
  if (!WEATHER_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) return null;
  try {
    let place = findPlace(q);
    if (!place) {
      const guess = guessCityToken(q);
      if (guess) place = await geocodeCity(guess);
    }
    if (!place) place = DEFAULT_PLACE;
    const fcUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.lat + '&longitude=' + place.lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,snowfall,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' +
      '&timezone=Asia%2FSeoul&forecast_days=2';
    const needAir = AIR_KEYWORDS.some((k) => lower.includes(k));
    const aqUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + place.lat + '&longitude=' + place.lon +
      '&current=pm10,pm2_5,european_aqi&timezone=Asia%2FSeoul';
    const fc = await fetchJsonWithTimeout(fcUrl, 3500);
    if (!fc || !fc.current) return null;
    const aq = needAir ? await fetchJsonWithTimeout(aqUrl, 3000) : null;
    return weatherSummaryText(fc, aq, place);
  } catch (e) {
    console.warn('[family-hub ai] weather lookup failed', e && e.message);
    return null;
  }
}

function cleanMessages(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const content = typeof m.content === 'string' ? m.content.trim().slice(0, MAX_MESSAGE_CHARS) : '';
    if (!content) continue;
    out.push({ role, content });
  }
  const trimmed = out.slice(-MAX_MESSAGES);
  while (trimmed.length && trimmed[trimmed.length - 1].role !== 'user') trimmed.pop();
  return trimmed;
}

function buildSystemPrompt(context, today, weatherText) {
  const ctx = (context && typeof context === 'object') ? context : {};
  let ctxJson = '';
  try {
    ctxJson = JSON.stringify(ctx, null, 1);
  } catch (e) {
    ctxJson = '{}';
  }
  if (ctxJson.length > MAX_CONTEXT_CHARS) ctxJson = ctxJson.slice(0, MAX_CONTEXT_CHARS) + '\n... (생략)';
  const memberText = Array.isArray(ctx.familyMembers)
    ? ctx.familyMembers.map((m) => `${m && m.emoji ? m.emoji : ''} ${m && m.name ? m.name : ''}`.trim()).filter(Boolean).join(', ')
    : '';
  const todayText = (ctx.today && typeof ctx.today === 'string') ? ctx.today : (typeof today === 'string' ? today : '');
  const weekdayText = (ctx.weekday && typeof ctx.weekday === 'string') ? ctx.weekday : '';
  const liveBlock = weatherText ? `\n\n${weatherText}` : '';

  return `${SAFE_FAMILY_TONE}

[오늘 날짜] ${todayText || '알 수 없음'} ${weekdayText}
[가족 구성원] ${memberText || '데이터 없음'}${liveBlock}

[우리 집 데이터] 아래 JSON은 이 가족이 지금 이 앱에 저장해 둔 실제 내용이야. 우리 집에 관한 질문에 답할 때 근거로 써.
${ctxJson}`;
}

function extractReplyText(data) {
  const cand = data && Array.isArray(data.candidates) ? data.candidates[0] : null;
  const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
  return parts
    .filter((p) => p && typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();
}

async function callGemini({ apiKey, model, messages, context, today, weatherText }) {
  const modelName = String(model || DEFAULT_MODEL).replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const basePayload = {
    systemInstruction: { parts: [{ text: buildSystemPrompt(context, today, weatherText) }] },
    contents: messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    })),
    generationConfig: {
      temperature: 0.6,
      topP: 0.9,
      maxOutputTokens: 1024
    }
  };

  async function post(payload) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      let d = null;
      try { d = await r.json(); } catch (e) { d = null; }
      return { resp: r, data: d };
    } catch (e) {
      console.error('[family-hub ai] network error', e && e.message);
      return null;
    }
  }

  let resp = null;
  let data = null;
  let grounded = false;

  /* 1) 실시간 검색(google_search) 그라운딩 먼저 시도 → 막히면(400/403/429 등) 도구 없이 자동 폴백 */
  if (Date.now() >= groundingCooldownUntil) {
    const g = await post(Object.assign({}, basePayload, { tools: [{ google_search: {} }] }));
    if (!g) return { error: 'Gemini 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' };
    if (g.resp.ok) {
      if (extractReplyText(g.data)) {
        resp = g.resp; data = g.data; grounded = true;
      } else {
        groundingCooldownUntil = Date.now() + GROUNDING_COOLDOWN_MS;
      }
    } else {
      groundingCooldownUntil = Date.now() + GROUNDING_COOLDOWN_MS;
      const gDetail = (g.data && g.data.error && g.data.error.message) ? String(g.data.error.message) : ('HTTP ' + g.resp.status);
      console.warn('[family-hub ai] google_search grounding unavailable → plain fallback', g.resp.status, gDetail.slice(0, 140));
    }
  }

  /* 2) 도구 없는 일반 호출 (폴백 또는 그라운딩 쿨다운 중) */
  if (!resp) {
    const p = await post(basePayload);
    if (!p) return { error: 'Gemini 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' };
    resp = p.resp; data = p.data;
  }

  if (!resp.ok) {
    const detail = data && data.error && data.error.message ? String(data.error.message) : `HTTP ${resp.status}`;
    console.error('[family-hub ai] Gemini error', resp.status, detail);
    if (resp.status === 429) return { error: '오늘은 Gemini 무료 사용 한도를 넘었어요. 잠시 후 다시 시도해 주세요.', quotaExceeded: true };
    if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
      return { error: 'Gemini API 키나 모델 설정을 확인해 주세요. (' + detail.slice(0, 120) + ')' };
    }
    return { error: 'AI가 지금 대답하기 어려워요. 잠시 후 다시 시도해 주세요.' };
  }

  let reply = extractReplyText(data);
  if (!reply) {
    const block = data && data.promptFeedback && data.promptFeedback.blockReason;
    if (block) return { reply: '이 질문에는 안전하게 답하기 어려워요. 가족과 함께하는 다른 질문을 해 주세요. 😊', model: modelName, grounded: grounded };
    return { error: 'AI가 빈 답변을 보냈어요. 다시 질문해 주세요.' };
  }

  reply = reply.replace(/\*\*/g, '').replace(/^#{1,6}\s*/gm, '').trim();
  return { reply: reply.slice(0, 4000), model: modelName, grounded: grounded };
}

/* ---------------- 일일 사용량 (태평양 자정 기준 · Supabase ai_usage_daily) ---------------- */
function getPacificDateKey(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(now);
  } catch (e) {
    const t = new Date(now.getTime() - 8 * 3600 * 1000);
    return t.toISOString().slice(0, 10);
  }
}

/* 다음 태평양 자정이 몇 시(한국 시간, 0~23)인지 계산 (PST 17시 · PDT 16시) */
function getResetHourKst(now = new Date()) {
  try {
    const parts = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles', hour12: false, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(now).forEach((p) => { parts[p.type] = p.value; });
    const hr = Number(parts.hour) % 24;
    const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), hr, Number(parts.minute), Number(parts.second));
    const offsetMs = asUtc - Math.floor(now.getTime() / 1000) * 1000;
    const nextMidnightUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + 1, 0, 0, 0) - offsetMs;
    return new Date(nextMidnightUtc + 9 * 3600 * 1000).getUTCHours();
  } catch (e) {
    return 17;
  }
}

function sbConfig(env) {
  const url = String((env && (env.SUPABASE_URL || env.SUPABASE_PROJECT_URL)) || '').trim().replace(/\/+$/, '') || FALLBACK_SUPABASE_URL;
  const key = String((env && (env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY)) || '').trim() || FALLBACK_SUPABASE_ANON_KEY;
  return { url, key };
}

function cleanFamilyCode(v) {
  const s = String(v || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(s) ? s : DEFAULT_FAMILY_CODE;
}

function dailyLimit(env) {
  const n = Number(env && env.GEMINI_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAILY_LIMIT;
}

function buildUsage(used, limit, quotaDate, resetHourKst) {
  const u = Math.max(0, Math.floor(Number(used) || 0));
  return { used: u, limit, remaining: Math.max(0, limit - u), quotaDate, resetHourKst };
}

async function readUsage(env, familyCode, now = new Date()) {
  const { url, key } = sbConfig(env);
  const quotaDate = getPacificDateKey(now);
  const limit = dailyLimit(env);
  const resetHourKst = getResetHourKst(now);
  const headers = { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' };
  try {
    const q = `${url}/rest/v1/${USAGE_TABLE}?family_code=eq.${encodeURIComponent(familyCode)}&quota_date=eq.${encodeURIComponent(quotaDate)}&select=count`;
    const r = await fetch(q, { headers });
    if (!r.ok) return null;
    const rows = await r.json();
    const used = Array.isArray(rows) && rows[0] ? Number(rows[0].count) || 0 : 0;
    return { ok: true, usage: buildUsage(used, limit, quotaDate, resetHourKst) };
  } catch (e) {
    console.warn('[family-hub ai] usage read failed', e && e.message);
    return null;
  }
}

async function bumpUsage(env, familyCode, now = new Date()) {
  const { url, key } = sbConfig(env);
  const quotaDate = getPacificDateKey(now);
  const limit = dailyLimit(env);
  const resetHourKst = getResetHourKst(now);
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' };
  try {
    /* 1) SQL 함수(increment_ai_usage)로 원자적 +1 */
    const rpc = await fetch(`${url}/rest/v1/rpc/increment_ai_usage`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_family_code: familyCode, p_quota_date: quotaDate })
    });
    if (rpc.ok) {
      let v = null;
      try { v = await rpc.json(); } catch (e) { v = null; }
      const n = Array.isArray(v) ? Number(v[0]) : Number(v);
      if (Number.isFinite(n) && n >= 0) return { ok: true, usage: buildUsage(n, limit, quotaDate, resetHourKst) };
    }
    /* 2) 폴백: 현재 값 읽고 +1 upsert (가족 규모의 가벼운 동시성) */
    const cur = await fetch(`${url}/rest/v1/${USAGE_TABLE}?family_code=eq.${encodeURIComponent(familyCode)}&quota_date=eq.${encodeURIComponent(quotaDate)}&select=count`, { headers });
    let used = 0;
    if (cur.ok) {
      const rows = await cur.json();
      used = Array.isArray(rows) && rows[0] ? Number(rows[0].count) || 0 : 0;
    }
    const next = used + 1;
    const up = await fetch(`${url}/rest/v1/${USAGE_TABLE}?on_conflict=family_code,quota_date`, {
      method: 'POST',
      headers: Object.assign({}, headers, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ family_code: familyCode, quota_date: quotaDate, count: next, updated_at: new Date().toISOString() })
    });
    if (!up.ok) return null;
    return { ok: true, usage: buildUsage(next, limit, quotaDate, resetHourKst) };
  } catch (e) {
    console.warn('[family-hub ai] usage bump failed', e && e.message);
    return null;
  }
}

function jsonResponse(status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

/* GET /api/chat?usage=1&familyCode=... → 오늘 사용량 { ok, used, limit, remaining, quotaDate, resetHourKst } */
export async function onRequestGet(context) {
  const { request, env } = context;
  let url = null;
  try { url = new URL(request.url); } catch (e) { url = null; }
  if (!url || url.searchParams.get('usage') !== '1') {
    return jsonResponse(400, { ok: false, error: 'usage=1 로 오늘 사용량을 조회하거나, POST로 질문을 보내 주세요.' });
  }
  const familyCode = cleanFamilyCode(url.searchParams.get('familyCode'));
  const res = await readUsage(env, familyCode);
  if (!res || !res.ok) return jsonResponse(200, { ok: false, error: 'usage_unavailable' });
  return jsonResponse(200, Object.assign({ ok: true }, res.usage));
}

/* ---------------- Cloudflare Pages Function ---------------- */
export async function onRequestPost(context) {
  const { request, env } = context;

  const apiKey = env && env.GEMINI_API_KEY ? String(env.GEMINI_API_KEY).trim() : '';
  const model = env && env.GEMINI_MODEL ? String(env.GEMINI_MODEL).trim() : DEFAULT_MODEL;
  if (!apiKey) {
    return jsonResponse(500, { error: '서버에 GEMINI_API_KEY 환경변수가 설정되지 않았어요. Cloudflare Pages 설정 > Environment variables 를 확인해 주세요.' });
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse(400, { error: '요청 형식이 올바르지 않아요.' });
  }
  if (!body || typeof body !== 'object') {
    return jsonResponse(400, { error: '요청 내용이 비어 있어요.' });
  }

  const messages = cleanMessages(body.messages);
  if (!messages.length) {
    return jsonResponse(400, { error: '질문 내용이 비어 있어요.' });
  }

  const familyCode = cleanFamilyCode(body.familyCode);
  const limit = dailyLimit(env);

  /* 오늘 가족 합산 사용량이 한도에 닿았으면 Gemini를 부르지 않고 안내 */
  const before = await readUsage(env, familyCode);
  if (before && before.ok && before.usage.used >= limit) {
    return jsonResponse(429, { error: '오늘 AI 사용 한도(' + limit + '회)를 다 썼어요. 초기화되면 다시 쓸 수 있어요.', usage: before.usage });
  }

  const lastUser = messages[messages.length - 1];
  const weatherText = await getWeatherText(lastUser ? lastUser.content : '');

  const result = await callGemini({
    apiKey,
    model,
    messages,
    context: body.context,
    today: body.today,
    weatherText
  });

  if (result.error) {
    const cur = await readUsage(env, familyCode);
    const payload = { error: result.error };
    if (cur && cur.ok) payload.usage = cur.usage;
    return jsonResponse(result.quotaExceeded ? 429 : 502, payload);
  }

  /* Gemini 응답 성공(200) 직후 오늘 카운트 +1 */
  const bump = await bumpUsage(env, familyCode);
  const payload = { reply: result.reply, model: result.model || model, grounded: !!result.grounded, weather: !!weatherText };
  if (bump && bump.ok) payload.usage = bump.usage;
  return jsonResponse(200, payload);
}
