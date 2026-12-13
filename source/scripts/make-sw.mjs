// 빌드 후 dist/sw.js 생성: 앱 파일 목록을 미리 저장해 인터넷 없이도 열리게
import { readdirSync, writeFileSync } from "fs";
const assets = readdirSync("dist/assets").map((f) => "./assets/" + f);
const icons = readdirSync("dist/icons").map((f) => "./icons/" + f);
const shell = ["./", "./index.html", "./manifest.webmanifest", ...assets, ...icons];
const ver = "health-" + assets.map((a) => a.split("-").pop()).join("").replace(/\W/g, "").slice(0, 16);
writeFileSync("dist/sw.js", `// 서비스 워커: 설치 + 인터넷 없이도 열리게 (건강 기록은 여기 아닌 브라우저 저장소에 있음)
const CACHE = '${ver}';
const SHELL = ${JSON.stringify(shell)};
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
`);
console.log("sw.js", ver, shell.length);
