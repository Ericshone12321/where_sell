// 主程式：把資料、地圖、搜尋、購物清單串在一起
import { loadAll, setFakeDelay } from "./api.js";
import { createMap } from "./map.js";
import { planTrip } from "./planner.js";
import { renderConnection, renderNavigation, renderRequests } from "./network.js";
import { initNetTest } from "./nettest.js";
import {
  distance, formatDistance, walkMinutes, isOpen, hoursText,
  stockLevel, stockText, timeAgo, escapeHtml, onlineLinks,
} from "./util.js";

const $ = (sel) => document.querySelector(sel);
const DEFAULT_USER = { x: 560, y: 270 }; // 預設在大學門口

const state = {
  data: null,
  map: null,
  tab: "search",
  category: "all",
  query: "",
  productId: null,
  sortBy: "distance",
  openOnly: false,
  user: JSON.parse(localStorage.getItem("whereToBuy.user") || "null") || DEFAULT_USER,
  cart: JSON.parse(localStorage.getItem("whereToBuy.cart") || "[]"),
  plan: null,
  quality: null, // 最近一次連線品質結果
};

const save = () => {
  localStorage.setItem("whereToBuy.user", JSON.stringify(state.user));
  localStorage.setItem("whereToBuy.cart", JSON.stringify(state.cart));
};

const itemAt = (storeId, pid) => state.data.inventory.stores[storeId].items[pid];
const productById = (pid) => state.data.products.find((p) => p.id === pid);

// ---------------- 查詢商品 ----------------

function renderCategories() {
  const cats = [{ id: "all", name: "全部", icon: "" }, ...state.data.categories];
  $("#categories").innerHTML = cats
    .map((c) => `<button class="chip ${c.id === state.category ? "active" : ""}" data-cat="${c.id}">${c.icon} ${escapeHtml(c.name)}</button>`)
    .join("");
}

function matches(p) {
  if (state.category !== "all" && p.category !== state.category) return false;
  const text = `${p.name} ${p.keywords}`.toLowerCase();
  return state.query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w));
}

function renderProducts() {
  const { products, stores, categories } = state.data;
  const list = products.filter(matches);
  if (!list.length) {
    $("#productList").innerHTML = `<p class="empty">找不到「${escapeHtml(state.query)}」，換個關鍵字試試看？</p>`;
    return;
  }
  $("#productList").innerHTML = list
    .map((p) => {
      const avail = stores.map((s) => itemAt(s.id, p.id)).filter((it) => it?.stock > 0);
      const cat = categories.find((c) => c.id === p.category);
      const min = avail.length ? Math.min(...avail.map((it) => it.price)) : null;
      return `<button class="product" data-pid="${p.id}">
        <span><span class="name">${escapeHtml(p.name)}</span><br><span class="meta">${cat.icon} ${escapeHtml(cat.name)}</span></span>
        <span class="avail ${avail.length ? "" : "none"}">${avail.length ? `${avail.length} 家有貨<br><span class="meta">最低 $${min}</span>` : "附近都缺貨"}</span>
      </button>`;
    })
    .join("");
}

function showProduct(pid) {
  state.productId = pid;
  $("#productList").hidden = true;
  $("#categories").hidden = true;
  $("#productDetail").hidden = false;
  renderDetail();
}

function hideProduct() {
  state.productId = null;
  $("#productList").hidden = false;
  $("#categories").hidden = false;
  $("#productDetail").hidden = true;
  updateMap();
}

function renderDetail() {
  const p = productById(state.productId);
  if (!p) return;
  $("#detailName").textContent = p.name;
  const inCart = state.cart.includes(p.id);
  $("#addToList").textContent = inCart ? "✓ 已在購物清單" : "＋ 加入購物清單";
  $("#addToList").disabled = inCart;

  const rows = state.data.stores
    .map((s) => ({ s, item: itemAt(s.id, p.id), dist: distance(state.user, s), open: isOpen(s) }))
    .filter((r) => r.item) // 只列出有賣這項商品的店
    .filter((r) => !state.openOnly || r.open)
    .sort((a, b) => {
      // 有貨的排前面，再依使用者選的方式排序
      const rank = (r) => (r.item.stock > 0 ? 0 : 1);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return state.sortBy === "price" ? a.item.price - b.item.price : a.dist - b.dist;
    });

  const lastChecked = (s) => timeAgo(state.data.inventory.stores[s.id].lastChecked);
  $("#storeList").innerHTML = rows.length
    ? rows
        .map(({ s, item, dist, open }) => {
          const lv = stockLevel(item);
          return `<li class="store ${lv}" data-sid="${s.id}">
            <span class="s-name">${escapeHtml(s.name)}
              <span class="tag ${lv}">${stockText(item)}</span>
              ${open ? "" : `<span class="tag closed">休息中</span>`}
            </span>
            <span class="s-price">$${item.price}</span>
            <span class="s-meta">📍 ${formatDistance(dist)}・走路約 ${walkMinutes(dist)} 分鐘・${escapeHtml(s.address)}</span>
            <span class="s-meta">🕘 ${hoursText(s)}・庫存更新於 ${lastChecked(s)}</span>
          </li>`;
        })
        .join("")
    : `<p class="empty">${state.openOnly ? "現在營業中的店都沒有賣這項商品" : "附近沒有店家賣這項商品"}</p>`;

  const anyStock = rows.some((r) => r.item.stock > 0);
  $("#onlineLinks").innerHTML =
    `${anyStock ? "也可以比較網購價格：" : "😢 附近買不到，試試網購："}` +
    onlineLinks(p.name).map(([n, url]) => `<a href="${url}" target="_blank" rel="noopener">${n}</a>`).join("");

  updateMap();
}

// ---------------- 購物清單 ----------------

function renderCart() {
  $("#listCount").textContent = state.cart.length;
  $("#cart").innerHTML = state.cart.length
    ? state.cart
        .map((pid) => `<li><span>${escapeHtml(productById(pid).name)}</span><button class="remove" data-remove="${pid}" aria-label="移除">✕</button></li>`)
        .join("")
    : `<p class="empty">清單是空的，先去「查詢商品」加入要買的東西吧！</p>`;
  $("#planBtn").disabled = !state.cart.length;
}

function runPlan() {
  if (!state.cart.length) {
    state.plan = null;
    $("#planResult").innerHTML = "";
    updateMap();
    return;
  }
  state.plan = planTrip(state.cart, {
    ...state.data,
    user: state.user,
    mode: $("#planMode").value,
    openOnly: $("#planOpenOnly").checked,
  });
  renderPlan();
}

function renderPlan() {
  const { stops, missing, totalPrice, totalDistance } = state.plan;
  let pos = state.user;
  const stopHtml = stops
    .map((st, i) => {
      const d = distance(pos, st.store);
      pos = st.store;
      return `<div class="stop">
        <div class="stop-head"><span><span class="stop-no">${i + 1}</span>${escapeHtml(st.store.name)}</span><span>$${st.subtotal}</span></div>
        <div class="s-meta">前一站走過去 ${formatDistance(d)}（約 ${walkMinutes(d)} 分鐘）・${escapeHtml(st.store.address)}</div>
        <ul>${st.items.map((it) => `<li>${escapeHtml(it.product.name)} — $${it.price}</li>`).join("")}</ul>
      </div>`;
    })
    .join("");

  const missingHtml = missing.length
    ? `<div class="stop missing">
        <div class="stop-head">⚠️ 附近買不到（${missing.length} 項）</div>
        <ul>${missing
          .map((p) => `<li>${escapeHtml(p.name)}：${onlineLinks(p.name).map(([n, url]) => `<a href="${url}" target="_blank" rel="noopener">${n}</a>`).join("、")}</li>`)
          .join("")}</ul>
      </div>`
    : "";

  $("#planResult").innerHTML = `
    <div class="plan-summary">
      <div><b>${stops.length}</b><span>家店</span></div>
      <div><b>${formatDistance(totalDistance)}</b><span>總路程（約 ${walkMinutes(totalDistance)} 分）</span></div>
      <div><b>$${totalPrice}</b><span>總金額</span></div>
    </div>
    ${stopHtml}${missingHtml}`;
  updateMap();
}

// ---------------- 地圖 ----------------

function updateMap() {
  const { map } = state;
  if (!map) return;
  map.setUser(state.user);
  if (state.tab === "search" && state.productId) {
    const status = {};
    for (const s of state.data.stores) {
      const it = itemAt(s.id, state.productId);
      if (it) status[s.id] = stockLevel(it);
    }
    map.setStatus(status);
  } else {
    map.setStatus(null);
  }
  map.setRoute(state.user, state.tab === "list" && state.plan ? state.plan.stops.map((st) => st.store) : []);
}

function onStoreClick(sid) {
  state.map.highlight(sid);
  const row = document.querySelector(`.store[data-sid="${sid}"]`);
  document.querySelectorAll(".store.highlight").forEach((r) => r.classList.remove("highlight"));
  if (row) {
    row.classList.add("highlight");
    row.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

// ---------------- 分頁與網路狀態 ----------------

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
    b.setAttribute("aria-selected", b.dataset.tab === tab);
  });
  for (const t of ["search", "list", "network"]) $(`#tab-${t}`).hidden = t !== tab;
  if (tab === "network") renderNetwork();
  updateMap();
}

function renderNetwork() {
  renderConnection($("#connInfo"));
  renderNavigation($("#navInfo"));
  renderRequests($("#netTable"), $("#netLog"));
}

function updateOnline() {
  const el = $("#netStatus");
  const q = navigator.onLine ? state.quality : null;
  el.classList.toggle("online", navigator.onLine);
  el.classList.toggle("offline", !navigator.onLine);
  for (const lv of ["good", "fair", "poor"]) el.classList.toggle(lv, q?.level === lv);
  el.querySelector(".label").textContent = !navigator.onLine
    ? "離線中"
    : q
      ? `${q.label}${q.avg != null ? `・${Math.round(q.avg)} ms` : ""}`
      : "線上";
  el.title = q ? q.advice : "網路連線狀態";
  if (state.tab === "network") renderNetwork();
}

// 連線品質測試或監測有新結果時，更新右上角的狀態
function onQuality(rating, avg) {
  state.quality = { ...rating, avg };
  updateOnline();
}

function showNotice(html) {
  $("#notice").innerHTML = html;
  $("#notice").hidden = !html;
}

async function load(opts) {
  const result = await loadAll(opts);
  state.data = result.data;
  if (result.source === "cache") {
    const when = result.savedAt ? ` ${new Date(result.savedAt).toLocaleString("zh-TW")} ` : "之前";
    showNotice(`⚠️ 目前連不上伺服器，顯示的是${when}存下的資料，庫存可能不是最新的。`);
  } else {
    showNotice("");
  }
}

// ---------------- 事件綁定 ----------------

function bindEvents() {
  initNetTest({ onQuality });
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  $("#q").addEventListener("input", (e) => {
    state.query = e.target.value.trim();
    if (state.productId) hideProduct();
    renderProducts();
  });
  $("#categories").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-cat]");
    if (!chip) return;
    state.category = chip.dataset.cat;
    renderCategories();
    renderProducts();
  });
  $("#productList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pid]");
    if (btn) showProduct(btn.dataset.pid);
  });
  $("#backToList").addEventListener("click", hideProduct);
  $("#sortBy").addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderDetail();
  });
  $("#openOnly").addEventListener("change", (e) => {
    state.openOnly = e.target.checked;
    renderDetail();
  });
  $("#storeList").addEventListener("click", (e) => {
    const row = e.target.closest("[data-sid]");
    if (row) onStoreClick(row.dataset.sid);
  });
  $("#addToList").addEventListener("click", () => {
    if (!state.cart.includes(state.productId)) state.cart.push(state.productId);
    save();
    renderCart();
    renderDetail();
    if (state.plan) runPlan();
  });

  $("#cart").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove]");
    if (!btn) return;
    state.cart = state.cart.filter((pid) => pid !== btn.dataset.remove);
    save();
    renderCart();
    if (state.plan) runPlan();
  });
  $("#planBtn").addEventListener("click", runPlan);
  $("#planMode").addEventListener("change", () => state.plan && runPlan());
  $("#planOpenOnly").addEventListener("change", () => state.plan && runPlan());

  $("#fakeDelay").addEventListener("change", (e) => setFakeDelay(Number(e.target.value)));
  $("#reloadData").addEventListener("click", async (e) => {
    e.target.disabled = true;
    e.target.textContent = "⏳ 抓取中…";
    try {
      await load({ noCache: true });
      renderProducts();
      if (state.productId) renderDetail();
      if (state.plan) runPlan();
    } catch (err) {
      showNotice(`❌ 資料載入失敗：${escapeHtml(err.message)}`);
    }
    e.target.disabled = false;
    e.target.textContent = "🔄 重新抓取資料";
    renderNetwork();
  });

  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);
  navigator.connection?.addEventListener("change", () => state.tab === "network" && renderNetwork());
  window.addEventListener("load", () => setTimeout(() => state.tab === "network" && renderNetwork(), 0));
}

// ---------------- 啟動 ----------------

async function init() {
  bindEvents();
  updateOnline();
  $("#productList").innerHTML = `<p class="empty">⏳ 載入店家資料中…</p>`;
  try {
    await load();
  } catch (err) {
    $("#productList").innerHTML = `<p class="empty">❌ 無法載入資料：${escapeHtml(err.message)}<br>如果是直接用檔案開啟，請改用本機伺服器（見 README）。</p>`;
    return;
  }

  state.cart = state.cart.filter((pid) => productById(pid)); // 移除已不存在的商品
  state.map = createMap($("#map"), {
    stores: state.data.stores,
    onPick: (pos) => {
      state.user = pos;
      save();
      if (state.productId) renderDetail();
      if (state.plan) runPlan();
      updateMap();
    },
    onStoreClick,
  });

  renderCategories();
  renderProducts();
  renderCart();
  updateMap();

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

init();
