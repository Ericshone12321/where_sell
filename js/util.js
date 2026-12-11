// 共用小工具

export const METERS_PER_UNIT = 2; // 地圖上 1 單位 = 2 公尺
const WALK_METERS_PER_MIN = 75;

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y) * METERS_PER_UNIT;
}

export function formatDistance(m) {
  return m < 1000 ? `${Math.round(m)} 公尺` : `${(m / 1000).toFixed(1)} 公里`;
}

export function walkMinutes(m) {
  return Math.max(1, Math.round(m / WALK_METERS_PER_MIN));
}

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function isOpen(store, now = new Date()) {
  if (store.closedDays.includes(now.getDay())) return false;
  const t = now.getHours() * 60 + now.getMinutes();
  return t >= toMinutes(store.open) && t < toMinutes(store.close);
}

const DAY_NAMES = ["日", "一", "二", "三", "四", "五", "六"];
export function hoursText(store) {
  const hours = store.open === "00:00" && store.close === "24:00" ? "24 小時" : `${store.open}–${store.close}`;
  const closed = store.closedDays.length ? `（週${store.closedDays.map((d) => DAY_NAMES[d]).join("、")}公休）` : "";
  return hours + closed;
}

export function stockLevel(item) {
  if (!item || item.stock === 0) return "out";
  return item.stock <= 3 ? "low" : "in";
}

export function stockText(item) {
  if (!item) return "沒有賣";
  if (item.stock === 0) return "缺貨";
  return item.stock <= 3 ? `剩 ${item.stock} 個` : "有貨";
}

export function timeAgo(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return `${min} 分鐘前`;
  if (min < 60 * 24) return `${Math.round(min / 60)} 小時前`;
  return new Date(iso).toLocaleDateString("zh-TW");
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function formatBytes(n) {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(1)} KB`;
}

export function onlineLinks(name) {
  const q = encodeURIComponent(name.replace(/\(.*?\)/g, "").trim());
  return [
    ["蝦皮", `https://shopee.tw/search?keyword=${q}`],
    ["露天", `https://www.ruten.com.tw/find/?q=${q}`],
    ["PChome", `https://24h.pchome.com.tw/search/?q=${q}`],
  ];
}
