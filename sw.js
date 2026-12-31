/* =====================================================================
   우리 가족 허브 · sw.js (서비스 워커 · 웹 푸시 기반)
   ---------------------------------------------------------------------
   · install           : 새 서비스 워커를 기다리지 않고 바로 준비
   · activate          : 열려 있는 화면을 바로 넘겨받고 예전 캐시 정리
   · push              : 가족 알림을 폰 알림으로 표시
                         (제목 · 본문 · 아이콘 · 배지 · 태그 · 눌렀을 때 열 주소)
   · notificationclick : 앱 창이 이미 열려 있으면 그 창을 앞으로, 없으면 새로 열기
   · 앱 화면(HTML·JS·CSS)은 캐시하지 않아요 → 항상 최신 버전이 바로 반영돼요.
   ===================================================================== */
'use strict';

// 캐시 버전 (앱 화면은 캐시하지 않지만, 새 버전 배포 시 신호용으로 올려 둬요)
const SW_VERSION = '2026-12-31-webpush-lockscreen';
const APP_TITLE = '우리 가족 허브';
const DEFAULT_ICON = './icons/icon-192.png';
const DEFAULT_BADGE = './icons/badge-72.png';
const DEFAULT_URL = './index.html';

self.addEventListener('install', (event) => {
  // 새 버전이 준비되면 기다리지 않고 바로 활성화해요.
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.indexOf('family-hub-') === 0).map((k) => caches.delete(k))
      );
    } catch (e) { /* 캐시가 없으면 그냥 넘어가요 */ }
    try { await self.clients.claim(); } catch (e) { /* ignore */ }
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* 푸시로 온 데이터를 어떤 모양이든 {title, body, icon, badge, tag, url}로 맞춰 줘요.
   지원 모양: {title, body, icon, badge, tag, url} / FCM {notification:{...}, data:{...}} / 문자열 */
function normalizePushData(raw) {
  let d = raw;
  if (raw) {
    if (typeof raw.json === 'function') {
      try { d = raw.json(); } catch (e) { d = undefined; }
    }
    if ((d === undefined || d === null) && typeof raw.text === 'function') {
      try {
        const txt = raw.text();
        try { d = JSON.parse(txt); } catch (e) { d = { body: String(txt) }; }
      } catch (e) { d = null; }
    }
  }
  if (typeof d === 'string') {
    try { d = JSON.parse(d); } catch (e) { d = { body: d }; }
  }
  if (!d || typeof d !== 'object') d = {};

  const payload = (d.payload && typeof d.payload === 'object') ? d.payload : d;
  const n = (payload.notification && typeof payload.notification === 'object') ? payload.notification : {};
  const dataObj = (payload.data && typeof payload.data === 'object') ? payload.data
    : ((d.data && typeof d.data === 'object') ? d.data : {});

  const title = payload.title || n.title || d.title || APP_TITLE;
  const body = payload.body || n.body || d.body || '새 알림이 도착했어요';
  const icon = payload.icon || n.icon || d.icon || DEFAULT_ICON;
  const badge = payload.badge || n.badge || d.badge || DEFAULT_BADGE;
  const tag = payload.tag || d.tag || 'family-hub-noti';
  const url = payload.url || dataObj.url || d.url || DEFAULT_URL;
  const kind = payload.kind || dataObj.kind || 'notice';

  return {
    title: String(title),
    body: String(body),
    icon: String(icon),
    badge: String(badge),
    tag: String(tag),
    url: String(url),
    kind: String(kind)
  };
}

self.addEventListener('push', (event) => {
  let info;
  try { info = normalizePushData(event.data); }
  catch (e) { info = normalizePushData(null); }

  const options = {
    body: info.body,
    icon: info.icon,
    badge: info.badge,
    tag: info.tag,
    renotify: true,
    requireInteraction: false,
    vibrate: [200, 100, 200],
    data: { url: info.url, kind: info.kind },
    actions: [{ action: 'open', title: '앱 열기' }]
  };

  event.waitUntil(
    self.registration.showNotification(info.title, options).catch(() => {})
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = (event.notification && event.notification.data) || {};
  let targetUrl = DEFAULT_URL;
  try { targetUrl = new URL(data.url || DEFAULT_URL, self.registration.scope).href; }
  catch (e) { targetUrl = self.registration.scope + 'index.html'; }

  event.waitUntil((async () => {
    let all = [];
    try { all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); }
    catch (e) { all = []; }

    for (const client of all) {
      if (client.url && client.url.indexOf(self.registration.scope) === 0) {
        try { await client.focus(); } catch (e) { /* ignore */ }
        // 앱이 열려 있으면 알림 종류(채팅·할 일·투표)에 맞는 탭으로 옮겨 줘요.
        try { client.postMessage({ type: 'NOTIFICATION_CLICK', url: targetUrl, kind: data.kind || 'notice' }); }
        catch (e) { /* ignore */ }
        return;
      }
    }
    try { await self.clients.openWindow(targetUrl); } catch (e) { /* ignore */ }
  })());
});
