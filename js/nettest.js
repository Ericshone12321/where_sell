// 連線品質測試：延遲、抖動、掉包、下載速度、穩定度監測、測試紀錄
import { escapeHtml } from "./util.js";

const PING_URL = "nettest/ping.txt";
const DOWNLOAD_URL = "nettest/2mb.bin";
const HISTORY_KEY = "whereToBuy.netHistory";
const PING_COUNT = 20;
const TIMEOUT_MS = 3000;
const MONITOR_INTERVAL = 2000;
const MONITOR_POINTS = 60; // 60 次 × 2 秒 = 最近 2 分鐘

// 監測久了 Resource Timing 紀錄會滿，滿了就清掉，不然量不到新的請求
performance.setResourceTimingBufferSize?.(500);
performance.addEventListener?.("resourcetimingbufferfull", () => performance.clearResourceTimings());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 0) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

// ---------------- 測量 ----------------

// 送一個很小的請求，量來回時間（RTT）
export async function ping() {
  const url = new URL(`${PING_URL}?t=${Date.now()}-${Math.random()}`, location.href).href;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const start = performance.now();
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    await res.arrayBuffer();
    const wall = performance.now() - start;
    if (!res.ok) return { ok: false };
    // 優先用瀏覽器記錄的「送出請求 → 收到第一個位元組」，比較接近真正的網路往返時間
    const t = performance.getEntriesByName(url).pop();
    const rtt = t && t.responseStart > 0 && t.requestStart > 0 ? t.responseStart - t.requestStart : wall;
    return { ok: true, ms: rtt, protocol: t?.nextHopProtocol || "" };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

// 抖動（jitter）：相鄰兩次延遲差距的平均，越小代表越穩定
function jitterOf(values) {
  if (values.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < values.length; i++) sum += Math.abs(values[i] - values[i - 1]);
  return sum / (values.length - 1);
}

function summarize(samples) {
  const ok = samples.filter((s) => s.ok).map((s) => s.ms);
  return {
    sent: samples.length,
    lost: samples.length - ok.length,
    loss: samples.length ? ((samples.length - ok.length) / samples.length) * 100 : 0,
    avg: ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null,
    min: ok.length ? Math.min(...ok) : null,
    max: ok.length ? Math.max(...ok) : null,
    jitter: jitterOf(ok),
  };
}

// 下載測試檔，用「位元組 × 8 ÷ 秒數」算出速度（Mbps）
async function downloadTest(onProgress) {
  const res = await fetch(`${DOWNLOAD_URL}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`下載失敗（${res.status}）`);
  const total = Number(res.headers.get("Content-Length")) || 2 * 1024 * 1024;
  const reader = res.body.getReader();
  const start = performance.now(); // 從收到回應開始算，不含等待伺服器的時間
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    const sec = (performance.now() - start) / 1000;
    onProgress?.(Math.min(bytes / total, 1), sec > 0 ? (bytes * 8) / sec / 1e6 : 0);
  }
  const sec = (performance.now() - start) / 1000;
  return { bytes, seconds: sec, mbps: (bytes * 8) / sec / 1e6 };
}

// 依結果判斷連線品質，並給出跟這個網站有關的建議
export function rate({ avg, jitter, loss, mbps }) {
  if (avg == null) {
    return { level: "poor", label: "無法連線", advice: "連不上伺服器。網站會改用上次存下的資料，庫存可能不是最新的，出發前建議先打電話跟店家確認。" };
  }
  if (avg > 300 || jitter > 100 || loss >= 10 || (mbps != null && mbps < 1)) {
    return { level: "poor", label: "連線不穩", advice: "延遲高或有掉包，庫存資料可能無法即時更新。網站會在連不上時改用離線快取，到店前請以店家實際庫存為準。" };
  }
  if (avg > 100 || jitter > 30 || loss > 0 || (mbps != null && mbps < 5)) {
    return { level: "fair", label: "連線普通", advice: "查詢會稍微慢一點。建議在 WiFi 下先把購物清單和路線規劃好，出門後只要看結果就好。" };
  }
  return { level: "good", label: "連線順暢", advice: "延遲低又穩定，庫存資料可以即時更新，地圖和路線規劃都能順暢使用。" };
}

// ---------------- 測試紀錄 ----------------

const loadHistory = () => JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
const saveHistory = (h) => localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 50)));

function toCsv(rows) {
  const head = ["時間", "網路", "網路類型(瀏覽器估計)", "HTTP版本", "平均延遲ms", "最低ms", "最高ms", "抖動ms", "掉包率%", "下載Mbps", "評等"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) =>
    [new Date(r.at).toLocaleString("zh-TW"), r.label, r.type, r.protocol, r.avg, r.min, r.max, r.jitter, r.loss, r.mbps, r.rating].map(esc).join(",")
  );
  return "﻿" + [head.map(esc).join(","), ...lines].join("\r\n"); // 加 BOM，Excel 開中文才不會亂碼
}

// ---------------- 穩定度折線圖 ----------------

const W = 400;
const H = 170;
const PAD = { top: 14, right: 10, bottom: 22, left: 40 };
const NS = "http://www.w3.org/2000/svg";

function niceMax(v) {
  for (const step of [50, 100, 200, 300, 500, 1000, 2000, 3000]) if (v <= step) return step;
  return Math.ceil(v / 1000) * 1000;
}

function drawChart(svg, samples) {
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const okVals = samples.filter((s) => s.ok).map((s) => s.ms);
  const yMax = niceMax(Math.max(50, ...okVals));
  const x = (i) => PAD.left + (i / (MONITOR_POINTS - 1)) * (W - PAD.left - PAD.right);
  const y = (v) => PAD.top + (1 - v / yMax) * (H - PAD.top - PAD.bottom);
  const offset = MONITOR_POINTS - samples.length; // 資料由右往左長

  let html = "";
  for (const v of [0, yMax / 2, yMax]) {
    html += `<line class="grid" x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(v)}" y2="${y(v)}"/>`;
    html += `<text class="axis" x="${PAD.left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  html += `<text class="axis" x="${PAD.left}" y="${H - 4}">2 分鐘前</text>`;
  html += `<text class="axis" x="${W - PAD.right}" y="${H - 4}" text-anchor="end">現在</text>`;

  // 折線遇到掉包就斷開，避免畫出不存在的數值
  const segments = [];
  let cur = [];
  samples.forEach((s, i) => {
    if (s.ok) cur.push([x(i + offset), y(s.ms)]);
    else if (cur.length) {
      segments.push(cur);
      cur = [];
    }
  });
  if (cur.length) segments.push(cur);
  for (const seg of segments) {
    const pts = seg.map((p) => p.join(",")).join(" ");
    if (seg.length > 1) {
      html += `<polygon class="area" points="${seg[0][0]},${y(0)} ${pts} ${seg[seg.length - 1][0]},${y(0)}"/>`;
    }
    html += `<polyline class="line" points="${pts}"/>`;
  }
  // 掉包：在頂端標紅色 ✕
  samples.forEach((s, i) => {
    if (!s.ok) html += `<text class="lost" x="${x(i + offset)}" y="${PAD.top + 4}" text-anchor="middle">✕</text>`;
  });
  const last = samples[samples.length - 1];
  if (last?.ok) html += `<circle class="dot" cx="${x(samples.length - 1 + offset)}" cy="${y(last.ms)}" r="4"/>`;
  html += `<line class="crosshair" y1="${PAD.top}" y2="${H - PAD.bottom}" visibility="hidden"/>`;
  svg.innerHTML = html;
  svg._geom = { x, offset };
}

function bindChartHover(svg, tooltip, getSamples) {
  const hide = () => {
    tooltip.hidden = true;
    svg.querySelector(".crosshair")?.setAttribute("visibility", "hidden");
  };
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("pointermove", (e) => {
    const samples = getSamples();
    if (!samples.length || !svg._geom) return hide();
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const { x, offset } = svg._geom;
    // 找最接近滑鼠 X 位置的那一筆
    let best = 0;
    samples.forEach((_, i) => {
      if (Math.abs(x(i + offset) - p.x) < Math.abs(x(best + offset) - p.x)) best = i;
    });
    const s = samples[best];
    const cx = x(best + offset);
    const ch = svg.querySelector(".crosshair");
    ch.setAttribute("x1", cx);
    ch.setAttribute("x2", cx);
    ch.setAttribute("visibility", "visible");

    tooltip.replaceChildren();
    const v = document.createElement("strong");
    v.textContent = s.ok ? `${Math.round(s.ms)} ms` : "✕ 逾時（掉包）";
    const t = document.createElement("span");
    t.textContent = s.at.toLocaleTimeString("zh-TW");
    tooltip.append(v, t);
    tooltip.hidden = false;
    const box = svg.getBoundingClientRect();
    const left = ((cx / W) * box.width);
    tooltip.style.left = `${Math.min(Math.max(left, 50), box.width - 50)}px`;
  });
}

// ---------------- 介面 ----------------

const fmt = (v, unit, d = 0) => (v == null ? "—" : `${round(v, d)} ${unit}`);

function tiles(items) {
  return `<div class="tiles">${items
    .map(([label, value]) => `<div class="tile"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></div>`)
    .join("")}</div>`;
}

export function initNetTest({ onQuality }) {
  const $ = (s) => document.querySelector(s);
  const runBtn = $("#runTest");
  const progress = $("#testProgress");
  const bar = progress.querySelector(".bar");
  const progText = progress.querySelector("span");

  // ---- 一鍵測試 ----
  runBtn.addEventListener("click", async () => {
    runBtn.disabled = true;
    progress.hidden = false;
    $("#testResult").innerHTML = "";
    const setProg = (ratio, text) => {
      bar.style.width = `${Math.round(ratio * 100)}%`;
      progText.textContent = text;
    };

    // 第一次請求含建立連線的時間，先暖身一次不列入計算
    setProg(0, "建立連線中…");
    await ping();

    const samples = [];
    let protocol = "";
    for (let i = 0; i < PING_COUNT; i++) {
      const r = await ping();
      samples.push(r);
      if (r.protocol) protocol = r.protocol;
      setProg(((i + 1) / PING_COUNT) * 0.5, `測量延遲 ${i + 1} / ${PING_COUNT}：${r.ok ? `${Math.round(r.ms)} ms` : "逾時"}`);
      await sleep(150);
    }
    const stats = summarize(samples);

    let dl = null;
    try {
      dl = await downloadTest((ratio, mbps) => setProg(0.5 + ratio * 0.5, `下載測試檔 ${Math.round(ratio * 100)}%：${mbps.toFixed(1)} Mbps`));
    } catch {
      dl = null;
    }

    const result = {
      at: Date.now(),
      label: $("#netLabel").value.trim() || "未命名",
      type: navigator.connection?.effectiveType?.toUpperCase() || "—",
      protocol: protocol || "—",
      avg: round(stats.avg, 1),
      min: round(stats.min, 1),
      max: round(stats.max, 1),
      jitter: round(stats.jitter, 1),
      loss: round(stats.loss, 1),
      mbps: dl ? round(dl.mbps, 2) : null,
    };
    const r = rate(result);
    result.rating = r.label;

    const history = loadHistory();
    history.unshift(result);
    saveHistory(history);

    progress.hidden = true;
    runBtn.disabled = false;
    $("#testResult").innerHTML = `
      <div class="rating ${r.level}">
        <div class="rating-head">${r.level === "good" ? "✅" : r.level === "fair" ? "⚠️" : "⛔"} ${escapeHtml(r.label)}</div>
        <p>${escapeHtml(r.advice)}</p>
      </div>
      ${tiles([
        ["平均延遲", fmt(result.avg, "ms")],
        ["抖動", fmt(result.jitter, "ms")],
        ["掉包率", `${result.loss}%`],
        ["下載速度", fmt(result.mbps, "Mbps", 1)],
      ])}
      <p class="hint">延遲範圍 ${fmt(result.min, "ms")} ～ ${fmt(result.max, "ms")}，共送出 ${stats.sent} 次、遺失 ${stats.lost} 次。
      下載 ${dl ? `${(dl.bytes / 1024 / 1024).toFixed(1)} MB，用了 ${dl.seconds.toFixed(2)} 秒` : "失敗"}。</p>`;
    renderHistory();
    onQuality?.(r, result.avg);
  });

  // ---- 穩定度監測 ----
  const svg = $("#monitorChart");
  const tooltip = $("#monitorTip");
  const monitorBtn = $("#monitorBtn");
  let monitorSamples = [];
  let monitorAll = []; // 本次監測的全部紀錄（算統計用）
  let timer = null;

  const renderMonitor = () => {
    drawChart(svg, monitorSamples);
    const s = summarize(monitorAll);
    const lastOk = [...monitorAll].reverse().find((x) => x.ok);
    $("#monitorStats").innerHTML = tiles([
      ["目前延遲", lastOk ? fmt(lastOk.ms, "ms") : "—"],
      ["平均延遲", fmt(s.avg, "ms")],
      ["抖動", fmt(s.jitter, "ms")],
      ["掉包", `${s.lost} / ${s.sent}`],
    ]);
  };

  const tick = async () => {
    const r = await ping();
    const sample = { ...r, at: new Date() };
    monitorAll.push(sample);
    monitorSamples.push(sample);
    if (monitorSamples.length > MONITOR_POINTS) monitorSamples.shift();
    renderMonitor();
    if (monitorAll.length % 5 === 0) {
      const s = summarize(monitorAll.slice(-15));
      onQuality?.(rate({ avg: s.avg, jitter: s.jitter, loss: s.loss, mbps: null }), s.avg);
    }
  };

  monitorBtn.addEventListener("click", () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      monitorBtn.textContent = "▶ 開始監測";
      return;
    }
    monitorSamples = [];
    monitorAll = [];
    monitorBtn.textContent = "⏸ 停止監測";
    tick();
    timer = setInterval(tick, MONITOR_INTERVAL);
  });
  bindChartHover(svg, tooltip, () => monitorSamples);
  renderMonitor();

  // ---- 紀錄 ----
  function renderHistory() {
    const h = loadHistory();
    $("#historyTable").innerHTML = h.length
      ? h
          .map(
            (r) => `<tr>
              <td>${new Date(r.at).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
              <td>${escapeHtml(r.label)}</td>
              <td>${escapeHtml(r.type)}</td>
              <td>${fmt(r.avg, "ms")}</td>
              <td>${fmt(r.jitter, "ms")}</td>
              <td>${r.loss}%</td>
              <td>${fmt(r.mbps, "Mbps", 1)}</td>
              <td>${escapeHtml(r.rating)}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="8">還沒有紀錄，在不同網路下各測一次，就能比較差異。</td></tr>`;
    $("#exportCsv").disabled = !h.length;
  }

  $("#exportCsv").addEventListener("click", () => {
    const blob = new Blob([toCsv(loadHistory())], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `連線測試紀錄_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $("#clearHistory").addEventListener("click", () => {
    if (!confirm("確定要清除所有測試紀錄嗎？")) return;
    saveHistory([]);
    renderHistory();
  });
  renderHistory();
}
