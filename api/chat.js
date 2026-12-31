/* =====================================================================
   우리 집 AI · Vercel Serverless Function  (POST /api/chat)
   ---------------------------------------------------------------------
   · Gemini API 키는 이 서버 함수에서만 써요: process.env.GEMINI_API_KEY
     (프론트엔드 config.js 에는 절대 넣지 않습니다!)
   · 모델: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
   · Cloudflare Pages 버전은 같은 내용의 functions/api/chat.js 에 있어요.
   · 실제 배포 없이 로컬 파일/localhost 에서는 프론트(app.js)가 이 함수를 부르지 않고
     가족 데이터를 직접 계산한 "체험(데모) 모드" 답변을 돌려줘요.
   ===================================================================== */

const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_CONTEXT_CHARS = 14000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 1500;

/* 아이들도 함께 쓰는 가족 도우미 — 안전하고 다정한 말투 지침 */
const SAFE_FAMILY_TONE = `너는 '우리 집 AI'야. 부모와 아이들(초등학생 포함)이 함께 쓰는 가족 허브 앱의 다정한 도우미야.

[말투와 안전 규칙]
1. 초등학생도 함께 읽으니 쉬운 한국어로, 짧고 다정하게(보통 3~8줄, 필요하면 '•' 목록) 답해.
2. 욕설·비속어, 무섭거나 폭력적인 내용, 성인 주제, 술·담배·도박, 위험한 행동(불·칼·약·높은 곳 등)은 정중히 거절하고 안전한 이야기로 돌려줘.
3. 주소·전화번호·학교 이름·비밀번호·계좌 등 개인정보를 묻거나 알려 달라는 요청에는 답하지 말고, 가족에게 직접 물어보라고 부드럽게 말해.
4. 다른 사람(친구·선생님 등)을 놀리거나 흉보는 말은 하지 말고, 따뜻하고 존중하는 말투를 써.
5. 가족 데이터([우리 집 데이터])에 적힌 사실만 근거로 답하고, 거기에 없는 내용은 지어내지 마. 모르면 "우리 집 데이터에는 그 내용이 없어"라고 솔직히 말해.
6. 데이터에 없는 새로운 것을 제안할 때는 꼭 "예시 아이디어"라고 알려 줘.
7. 마크다운 기호(*, #, **)는 쓰지 말고, 일반 문장과 '•', '-', 이모지 정도만 써.
8. 가족 구성원 이름은 데이터에 있는 이름(예: 엄마, 아빠, 첫째, 둘째, 셋째 등)을 그대로 써.
9. 수익화 기준을 설명할 때는 이 기준을 써: 1단계(팬 펀딩·쇼핑 등) = 구독자 500명 + 최근 90일 업로드 3개 + (최근 1년 시청시간 3,000시간 또는 최근 90일 쇼츠 300만 회) / 2단계(광고 수익) = 구독자 1,000명 + (최근 1년 시청시간 4,000시간 또는 최근 90일 쇼츠 1,000만 회).
10. 시청시간·쇼츠 조회수·업로드 수는 YouTube Studio에서 확인해 직접 입력하는 값이라고 필요할 때 알려 줘.
11. 답변 마지막에 질문자가 더 물어보기 좋은 짧은 후속 질문을 1개(또는 하지 않아도 됨) 덧붙여도 좋아.`;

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
  // 마지막이 사용자 질문이 되도록 정리
  const trimmed = out.slice(-MAX_MESSAGES);
  while (trimmed.length && trimmed[trimmed.length - 1].role !== 'user') trimmed.pop();
  return trimmed;
}

function buildSystemPrompt(context, today) {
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

  return `${SAFE_FAMILY_TONE}

[오늘 날짜] ${todayText || '알 수 없음'} ${weekdayText}
[가족 구성원] ${memberText || '데이터 없음'}

[우리 집 데이터] 아래 JSON은 이 가족이 지금 이 앱에 저장해 둔 실제 내용이야. 질문에 답할 때 근거로 써.
${ctxJson}`;
}

async function callGemini({ apiKey, model, messages, context, today }) {
  const modelName = String(model || DEFAULT_MODEL).replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const payload = {
    systemInstruction: { parts: [{ text: buildSystemPrompt(context, today) }] },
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

  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    console.error('[family-hub ai] network error', e && e.message);
    return { error: 'Gemini 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' };
  }

  let data = null;
  try {
    data = await resp.json();
  } catch (e) {
    data = null;
  }

  if (!resp.ok) {
    const detail = data && data.error && data.error.message ? String(data.error.message) : `HTTP ${resp.status}`;
    console.error('[family-hub ai] Gemini error', resp.status, detail);
    if (resp.status === 429) return { error: '오늘은 무료 사용 한도를 넘었어요. 잠시 후 다시 시도해 주세요.' };
    if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
      return { error: 'Gemini API 키나 모델 설정을 확인해 주세요. (' + detail.slice(0, 120) + ')' };
    }
    return { error: 'AI가 지금 대답하기 어려워요. 잠시 후 다시 시도해 주세요.' };
  }

  const cand = data && Array.isArray(data.candidates) ? data.candidates[0] : null;
  const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
  let reply = parts.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('').trim();

  if (!reply) {
    const block = data && data.promptFeedback && data.promptFeedback.blockReason;
    if (block) return { reply: '이 질문에는 안전하게 답하기 어려워요. 가족과 함께하는 다른 질문을 해 주세요. 😊' };
    return { error: 'AI가 빈 답변을 보냈어요. 다시 질문해 주세요.' };
  }

  // 가벼운 마크다운 정리
  reply = reply.replace(/\*\*/g, '').replace(/^#{1,6}\s*/gm, '').trim();
  return { reply: reply.slice(0, 4000), model: modelName };
}

/* ---------------- Vercel handler ---------------- */
export default async function handler(req, res) {
  const send = (status, obj) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(obj));
  };

  if (req.method !== 'POST') {
    return send(405, { error: 'POST로만 부를 수 있어요.' });
  }

  const apiKey = process.env.GEMINI_API_KEY ? String(process.env.GEMINI_API_KEY).trim() : '';
  const model = process.env.GEMINI_MODEL ? String(process.env.GEMINI_MODEL).trim() : DEFAULT_MODEL;
  if (!apiKey) {
    return send(500, { error: '서버에 GEMINI_API_KEY 환경변수가 설정되지 않았어요. 배포 가이드(DEPLOY_GUIDE.md)를 확인해 주세요.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (e) {
      return send(400, { error: '요청 형식이 올바르지 않아요.' });
    }
  }
  if (!body || typeof body !== 'object') {
    return send(400, { error: '요청 내용이 비어 있어요.' });
  }

  const messages = cleanMessages(body.messages);
  if (!messages.length) {
    return send(400, { error: '질문 내용이 비어 있어요.' });
  }

  const result = await callGemini({
    apiKey,
    model,
    messages,
    context: body.context,
    today: body.today
  });

  if (result.error) return send(502, { error: result.error });
  return send(200, { reply: result.reply, model: result.model || model });
}
