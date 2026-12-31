/* =====================================================================
   우리 가족 허브 · 무료 웹 푸시 발송  (POST /api/push · Vercel Serverless Function)
   ---------------------------------------------------------------------
   · 앱을 닫아 둔 가족 폰의 잠금화면에도 알림이 오게 해요. (100% 무료 구성)
       VAPID(ES256) + Supabase push_subscriptions + 이 함수 + sw.js 의 push 핸들러
   · 요청 body(JSON): { familyCode, kind, senderId, title, body, url }
   · 이 가족(family_code)의 구독 중 ‘보낸 사람(member_id)이 아닌 기기’에만
     RFC 8291(aes128gcm) 암호화 + RFC 8292(VAPID JWT) 서명으로 전송해요.
   · 푸시 서비스가 404/410(만료된 구독)을 답하면 Supabase에서 그 구독을 지워요.
   · 응답(JSON): { ok, total, sent, removed, failed }
   · ★ 비밀값 규칙
       - VAPID_PRIVATE_KEY(개인키 JWK JSON)는 Cloudflare Pages 의 암호화 Secret 에만 있어요.
         이 파일·프론트엔드·로그·응답 어디에도 절대 남기지 않습니다.
       - VAPID_PUBLIC_KEY 는 공개되어도 되는 값이라 config.js 에 있어요.
         (서버에서는 env.VAPID_PUBLIC_KEY 가 없으면 비밀 JWK의 x·y로부터 계산해요.)
   · 환경변수(Cloudflare Pages > Settings > Variables and Secrets):
       VAPID_PRIVATE_KEY  (Secret, 필수)  — P-256 개인키 JWK JSON
       VAPID_SUBJECT      (Plain, 선택)   — 예: mailto:jenifferbyun@gmail.com
       SUPABASE_URL / SUPABASE_ANON_KEY   (선택 — 없으면 아래 공개 상수를 씀)
   ===================================================================== */

const DEFAULT_SUPABASE_URL = 'https://ybypgubqnanjrjopfrke.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_mwvQqx8toM9bJkxAR0lGWQ_ZGXue7Qc';
const DEFAULT_SUBJECT = 'mailto:jenifferbyun@gmail.com';
const MAX_SUBS_PER_REQUEST = 60;
const PUSH_TTL_SECONDS = 86400;

const textEnc = new TextEncoder();

/* ---------------- 작은 유틸 ---------------- */
function b64urlToBytes(str) {
  let s = String(str || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64url(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function concatBytes() {
  let len = 0;
  for (let i = 0; i < arguments.length; i++) len += arguments[i].length;
  const out = new Uint8Array(len);
  let off = 0;
  for (let i = 0; i < arguments.length; i++) { out.set(arguments[i], off); off += arguments[i].length; }
  return out;
}

function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

/* HKDF(SHA-256) — WebCrypto 의 extract+expand 한 번 호출 (RFC 5869) */
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt, info: info },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

/* ---------------- RFC 8291 · aes128gcm 암호화 ----------------
   payloadBytes : 알림 JSON (UTF-8)
   uaPublic     : 구독의 p256dh (65바이트 비압축 점, 0x04로 시작)
   authSecret   : 구독의 auth (16바이트)
   opts(salt / asKeyPair) 는 RFC 테스트 벡터 재현용(선택). 실서비스에서는 비워 둬요. */
async function encryptPayload(payloadBytes, uaPublic, authSecret, opts) {
  const o = opts || {};
  let asPrivate, asPublic;
  if (o.asKey) {
    asPrivate = o.asKey;                       /* 테스트 벡터용: 이미 만든 개인키 */
    asPublic = o.asPublic;
  } else {
    const kp = o.asKeyPair || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    asPrivate = kp.privateKey;
    asPublic = o.asPublic || new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  }

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPrivate, 256));

  /* IKM = HKDF(salt=auth_secret, IKM=ecdh_secret, info="WebPush: info\0"||ua_public||as_public, 32) */
  const keyInfo = concatBytes(textEnc.encode('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);

  /* CEK·NONCE = HKDF(salt, IKM, "Content-Encoding: …\0") */
  const salt = o.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, concatBytes(textEnc.encode('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16);
  const nonce = await hkdf(salt, ikm, concatBytes(textEnc.encode('Content-Encoding: nonce'), new Uint8Array([0])), 12);

  /* 한 개의 레코드: payload || 0x02(마지막 레코드 표시) → AES-128-GCM (추가 인증 데이터 없음) */
  const record = concatBytes(payloadBytes, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, record));

  /* aes128gcm 헤더: salt(16) || rs(4, 4096) || idlen(1, 65) || keyid(as_public 65) */
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  const header = concatBytes(salt, rs, new Uint8Array([asPublic.length]), asPublic);
  return concatBytes(header, cipher);
}

/* ---------------- RFC 8292 · VAPID (ES256 JWT) ----------------
   VAPID_PRIVATE_KEY 에는 P-256 개인키 JWK JSON 이 들어 있어요: {"kty":"EC","crv":"P-256","x":..,"y":..,"d":..} */
async function buildVapidHeader(endpoint, env) {
  const rawKey = String((env && env.VAPID_PRIVATE_KEY) || '').trim();
  if (!rawKey) throw new Error('vapid_not_configured');
  let jwk;
  try { jwk = JSON.parse(rawKey); } catch (e) { throw new Error('vapid_key_invalid'); }
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d || !jwk.x || !jwk.y) throw new Error('vapid_key_invalid');

  const pubRaw = concatBytes(new Uint8Array([4]), b64urlToBytes(jwk.x), b64urlToBytes(jwk.y));
  const pubB64 = String((env && env.VAPID_PUBLIC_KEY) || '').trim() || bytesToB64url(pubRaw);

  const aud = new URL(endpoint).origin;
  const header = { typ: 'JWT', alg: 'ES256' };
  const payload = {
    aud: aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: String((env && env.VAPID_SUBJECT) || DEFAULT_SUBJECT)
  };
  const signingInput = bytesToB64url(textEnc.encode(JSON.stringify(header))) + '.' + bytesToB64url(textEnc.encode(JSON.stringify(payload)));

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d, ext: false },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: { name: 'SHA-256' } }, signingKey, textEnc.encode(signingInput)));
  return 'vapid t=' + signingInput + '.' + bytesToB64url(sig) + ', k=' + pubB64;
}

/* ---------------- 구독 하나로 푸시 전송 ---------------- */
async function sendOnePush(sub, payloadBytes, env) {
  const endpoint = String(sub.endpoint || '');
  const uaPublic = b64urlToBytes(sub.p256dh);
  const authSecret = b64urlToBytes(sub.auth);
  const body = await encryptPayload(payloadBytes, uaPublic, authSecret);
  const authHeader = await buildVapidHeader(endpoint, env);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': authHeader,
      'TTL': String(PUSH_TTL_SECONDS),
      'Urgency': sub.urgency || 'high',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream'
    },
    body: body
  });
  return res.status;
}

/* ---------------- Supabase REST ---------------- */
function supabaseConf(env) {
  const url = String((env && env.SUPABASE_URL) || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
  const key = String((env && (env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY)) || DEFAULT_SUPABASE_ANON_KEY);
  return { url: url, key: key };
}

async function loadSubscriptions(familyCode, env) {
  const sb = supabaseConf(env);
  const url = sb.url + '/rest/v1/push_subscriptions?select=id,family_code,member_id,endpoint,p256dh,auth&family_code=eq.' + encodeURIComponent(familyCode);
  const res = await fetch(url, { headers: { apikey: sb.key, 'Authorization': 'Bearer ' + sb.key } });
  if (!res.ok) throw new Error('subscription_lookup_' + res.status);
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

async function deleteSubscription(id, env) {
  const sb = supabaseConf(env);
  try {
    await fetch(sb.url + '/rest/v1/push_subscriptions?id=eq.' + encodeURIComponent(id), {
      method: 'DELETE',
      headers: { apikey: sb.key, 'Authorization': 'Bearer ' + sb.key, 'Prefer': 'return=minimal' }
    });
  } catch (e) { /* ignore */ }
}

/* ---------------- 요청 처리 ---------------- */
async function handlePush(request, env) {
  let data = {};
  try { data = await request.json(); } catch (e) { data = {}; }
  data = data || {};

  const familyCode = String(data.familyCode || '').trim();
  const senderId = String(data.senderId || '').trim();
  const kind = String(data.kind || 'notice').slice(0, 20);
  const title = String(data.title || '우리 가족 허브').slice(0, 120);
  const body = String(data.body || '').slice(0, 240);
  const url = String(data.url || './index.html').slice(0, 300);

  if (!familyCode) return jsonResponse({ ok: false, error: 'familyCode_required' }, 400);
  if (!env.VAPID_PRIVATE_KEY) return jsonResponse({ ok: false, error: 'vapid_not_configured' }, 500);

  let subs;
  try {
    subs = await loadSubscriptions(familyCode, env);
  } catch (e) {
    return jsonResponse({ ok: false, error: 'subscription_lookup_failed' }, 502);
  }

  /* 보낸 사람(member_id)과 같은 기기는 빼고 — 즉 “다른 가족의 폰”에만 보내요 */
  const targets = subs.filter((s) =>
    s && s.endpoint && s.p256dh && s.auth &&
    (!senderId || s.member_id !== senderId)
  ).slice(0, MAX_SUBS_PER_REQUEST);

  if (targets.length === 0) return jsonResponse({ ok: true, total: 0, sent: 0, removed: 0, failed: 0 }, 200);

  const message = JSON.stringify({
    title: title,
    body: body,
    url: url,
    kind: kind,
    tag: 'family-hub-' + kind,
    icon: './icons/icon-192.png'
  });
  const payloadBytes = textEnc.encode(message);

  const result = { ok: true, total: targets.length, sent: 0, removed: 0, failed: 0 };
  for (const sub of targets) {
    try {
      const status = await sendOnePush(sub, payloadBytes, env);
      if (status >= 200 && status < 300) {
        result.sent += 1;
      } else if (status === 404 || status === 410) {
        /* 만료·폐기된 구독 → Supabase에서 정리 */
        await deleteSubscription(sub.id, env);
        result.removed += 1;
      } else {
        result.failed += 1;
      }
    } catch (e) {
      result.failed += 1;
    }
  }
  return jsonResponse(result, 200);
}

/* ---------------- Vercel 진입점 ---------------- */
export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }
  const env = {
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY
  };
  let raw = req.body;
  if (raw === undefined || raw === null) raw = '';
  if (typeof raw !== 'string') raw = JSON.stringify(raw);
  const request = new Request('https://family-hub.local/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw });
  const out = await handlePush(request, env);
  const txt = await out.text();
  res.status(out.status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(txt);
}
