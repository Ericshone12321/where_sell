// 「網路資訊」分頁：顯示連線狀態、網頁載入過程、資料請求的耗時與傳輸量
import { netLog } from "./api.js";
import { escapeHtml, formatBytes } from "./util.js";

const ms = (v) => (v == null || Number.isNaN(v) ? "—" : `${Math.round(v)} ms`);

function kv(dl, rows) {
  dl.innerHTML = rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join("");
}

export function renderConnection(dl) {
  const c = navigator.connection;
  kv(dl, [
    ["連線狀態", navigator.onLine ? "線上" : "離線"],
    ["網路類型（估計）", c?.effectiveType ? c.effectiveType.toUpperCase() : "瀏覽器不支援"],
    ["估計下載頻寬", c?.downlink != null ? `${c.downlink} Mbps` : "—"],
    ["估計往返時間 RTT", c?.rtt != null ? `${c.rtt} ms` : "—"],
    ["省流量模式", c ? (c.saveData ? "開啟" : "關閉") : "—"],
    ["網址協定", location.protocol.replace(":", "").toUpperCase()],
    ["Service Worker 離線快取", "serviceWorker" in navigator && navigator.serviceWorker.controller ? "啟用中" : "未啟用"],
  ]);
}

export function renderNavigation(dl) {
  const [n] = performance.getEntriesByType("navigation");
  if (!n) {
    kv(dl, [["資料", "瀏覽器不支援 Navigation Timing"]]);
    return;
  }
  kv(dl, [
    ["HTTP 版本", n.nextHopProtocol || "—"],
    ["DNS 查詢", ms(n.domainLookupEnd - n.domainLookupStart)],
    ["TCP 連線", ms(n.connectEnd - n.connectStart)],
    ["TLS 加密交握", n.secureConnectionStart > 0 ? ms(n.connectEnd - n.secureConnectionStart) : "無（非 HTTPS 或沿用連線）"],
    ["等待伺服器回應 (TTFB)", ms(n.responseStart - n.requestStart)],
    ["下載 HTML", ms(n.responseEnd - n.responseStart)],
    ["HTML 大小", formatBytes(n.transferSize || n.decodedBodySize)],
    ["畫面可互動 (DOMContentLoaded)", ms(n.domContentLoadedEventEnd)],
    ["完全載入 (load)", n.loadEventEnd ? ms(n.loadEventEnd) : "載入中…"],
  ]);
}

export function renderRequests(tbody, logList) {
  tbody.innerHTML = netLog
    .slice(0, 9)
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.file)}</td>
        <td>${escapeHtml(r.protocol)}</td>
        <td>${ms(r.time)}${r.fakeDelay ? `<br><small>(含模擬 ${r.fakeDelay} ms)</small>` : ""}</td>
        <td>${formatBytes(r.transfer ?? r.bytes)}</td>
        <td>${escapeHtml(r.source)}</td>
      </tr>`
    )
    .join("") || `<tr><td colspan="5">尚無紀錄</td></tr>`;

  const rounds = [];
  for (let i = 0; i < netLog.length; i += 3) rounds.push(netLog.slice(i, i + 3));
  logList.innerHTML = rounds
    .map((group) => {
      const total = Math.max(...group.map((r) => r.time));
      const bytes = group.reduce((s, r) => s + r.bytes, 0);
      return `<li>${group[0].at.toLocaleTimeString("zh-TW")}：抓取 ${group.length} 個檔案，共 ${formatBytes(bytes)}，耗時 ${ms(total)}</li>`;
    })
    .join("");
}
