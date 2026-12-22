// 네트워크 우선 + 1.5초 안에 응답이 없으면 저장본 사용 (터널·산간에서도 바로 열리게)
const CACHE = "daepi-v1.1.0";
// 움직이는 장면(약 2MB)은 따로 둔다: 앱을 고칠 때마다 다시 받지 않게. 장면을 바꾸면 번호를 올린다
const SCENES = "daepi-scene-1";
const CLIPS = ["home", "s1", "s2", "s3", "s4"].flatMap(n => ["day", "night"].flatMap(k => [`scene/${n}_${k}.webp`, `scene/${n}_${k}.mp4`])).sort((a, b) => a.endsWith("mp4") - b.endsWith("mp4"));
const CORE = ["./", "index.html", "style.css", "app.js", "geo.js", "routes.json", "sign-photo.webp",
  "manifest.webmanifest", "icon-192.png", "icon-512.png", "favicon.png", "icon.svg", "privacy.html"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== SCENES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", e => {
  if (e.data !== "scenes") return;
  e.waitUntil((async () => {
    const c = await caches.open(SCENES);
    for (const f of CLIPS) if (!await c.match(f)) await c.add(f).catch(() => {}); // 하나씩, 실패해도 다음에 다시
  })());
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
  if (url.pathname.startsWith("/scene/")) { // 장면: 저장본 우선
    e.respondWith((async () => {
      const c = await caches.open(SCENES), hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.status === 200) e.waitUntil(c.put(req, res.clone()));
      return res;
    })());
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
