// 資料讀取（模擬後端 API）
// 網站放在 GitHub Pages，沒有真的後端，所以把資料放成 JSON 檔，用 fetch() 讀取，
// 效果就像呼叫一個只能讀取的 API。

const FILES = ["data/products.json", "data/stores.json", "data/inventory.json"];
const CACHE_KEY = "whereToBuy.dataCache";

export const netLog = []; // 每次請求的紀錄，給「網路資訊」分頁用
let fakeDelay = 0;

export function setFakeDelay(ms) {
  fakeDelay = ms;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, noCache) {
  const start = performance.now();
  // 加上時間參數，確保每次都產生新的請求，才量得到真正的網路耗時
  const fullUrl = noCache ? `${url}?t=${Date.now()}` : url;
  if (fakeDelay) await sleep(fakeDelay);
  const res = await fetch(fullUrl, { cache: noCache ? "no-store" : "default" });
  if (!res.ok) throw new Error(`${url} 回應 ${res.status}`);
  const text = await res.text();
  const end = performance.now();

  // Resource Timing：瀏覽器記錄的實際網路細節（協定、傳輸量）
  const absolute = new URL(fullUrl, location.href).href;
  const entries = performance.getEntriesByName(absolute);
  const timing = entries[entries.length - 1];

  // 判斷資料從哪裡來：
  // - Service Worker 在離線時回傳快取，會加上 X-From-SW-Cache 標頭
  // - 經過 Service Worker 的請求，瀏覽器量不到實際傳輸量（workerStart > 0）
  // - 沒經過 Service Worker 且傳輸量為 0，代表直接用了瀏覽器的 HTTP 快取
  const viaWorker = timing ? timing.workerStart > 0 : false;
  let source = "網路";
  if (res.headers.get("X-From-SW-Cache")) source = "離線快取";
  else if (!viaWorker && timing && timing.transferSize === 0 && timing.decodedBodySize > 0) source = "HTTP 快取";
  else if (viaWorker) source = "網路（經 SW）";
  // 傳輸量比內容小很多：伺服器回 304「沒有變更」，只傳了標頭，內容沿用快取
  else if (timing && timing.transferSize > 0 && timing.transferSize < timing.encodedBodySize) source = "網路（304 未變更）";

  netLog.unshift({
    file: url.split("/").pop(),
    time: end - start,
    fakeDelay,
    bytes: new Blob([text]).size,
    transfer: timing && !viaWorker ? timing.transferSize : null,
    protocol: timing?.nextHopProtocol || "—",
    source,
    at: new Date(),
  });
  return { json: JSON.parse(text), offline: source === "離線快取" };
}

// 讀取全部資料；連不上網路時改用上次存下的資料
export async function loadAll({ noCache = false } = {}) {
  try {
    const results = await Promise.all(FILES.map((f) => fetchJson(f, noCache)));
    const [products, stores, inventory] = results.map((r) => r.json);
    const data = { ...products, ...stores, inventory };
    if (results.some((r) => r.offline)) {
      // Service Worker 給的是離線快取：資料可用，但要提醒使用者可能不是最新的
      const savedAt = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}").savedAt;
      return { data, source: "cache", savedAt };
    }
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
    } catch {
      /* 儲存空間不足時略過 */
    }
    return { data, source: "network" };
  } catch (err) {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const { savedAt, data } = JSON.parse(cached);
      return { data, source: "cache", savedAt, error: err };
    }
    throw err;
  }
}
