// Service Worker：網路優先，連不上時改用快取，讓網站離線也打得開
const CACHE = "where-to-buy-v2";
const FILES = [
  "./",
  "index.html",
  "css/style.css",
  "js/app.js",
  "js/api.js",
  "js/map.js",
  "js/planner.js",
  "js/network.js",
  "js/nettest.js",
  "js/util.js",
  "data/products.json",
  "data/stores.json",
  "data/inventory.json",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // 連線品質測試的檔案一定要走真正的網路，不經過 Service Worker
  if (url.pathname.includes("/nettest/")) return;

  e.respondWith(
    // cache: "no-cache"：每次都向伺服器確認是否有新版（沒變的話只回 304，很省流量）
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        // 成功就順便更新快取（去掉 ?t= 參數，同一個檔案只存一份）
        if (res.ok) {
          const copy = res.clone();
          url.search = "";
          caches.open(CACHE).then((c) => c.put(url.href, copy));
        }
        return res;
      })
      .catch(async () => {
        url.search = "";
        const cached = await caches.match(url.href);
        if (!cached) return Response.error();
        // 加一個標頭，讓網頁知道這份資料來自離線快取
        const headers = new Headers(cached.headers);
        headers.set("X-From-SW-Cache", "1");
        return new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers });
      })
  );
});
