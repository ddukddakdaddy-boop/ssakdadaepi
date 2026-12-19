// 네트워크 우선 + 1.5초 안에 응답이 없으면 저장본 사용 (터널·산간에서도 바로 열리게)
const CACHE = "daepi-v1.0.9";
const CORE = ["./", "index.html", "style.css", "app.js", "geo.js", "routes.json", "sign-photo.webp",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "favicon.png", "icon.svg", "privacy.html"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "stats.ddukddakdaddy.com") return; // 통계는 저장본을 쓰지 않음
  if (url.origin !== location.origin) {
    // 글꼴 등 외부 파일: 저장본 우선
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
    net.catch(() => {});
    const timer = new Promise(r => setTimeout(r, 1500));
    const first = await Promise.race([net.catch(() => null), timer]);
    if (first) return first;
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === "navigate" && await cache.match("index.html"));
    return hit || net;
  })());
});
