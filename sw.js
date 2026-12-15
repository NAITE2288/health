// 서비스 워커: 설치 + 인터넷 없이도 열리게 (건강 기록은 여기 아닌 브라우저 저장소에 있음)
const CACHE = 'health-BK9G8sqdjsDGi8UR';
const SHELL = ["./","./index.html","./manifest.webmanifest","./assets/index-BK9G8sqd.js","./assets/index-DGi8URqS.css","./assets/xlsx-Cznzrv2E.js","./icons/apple-touch-icon.png","./icons/favicon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png"];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('health-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res;
    }).catch(() => new Response('', { status: 503 }))));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // 인터넷 먼저(새 버전 바로 반영), 안 되면 저장본
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
