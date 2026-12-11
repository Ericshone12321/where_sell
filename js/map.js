// 用 SVG 畫一個模擬城鎮的地圖（不需要外部地圖服務）

const NS = "http://www.w3.org/2000/svg";
const COLORS = { in: "#16a34a", low: "#f59e0b", out: "#9aa4ae", neutral: "#0f766e" };

const STREETS = [
  // [x1, y1, x2, y2, 名稱, 標籤位置]
  [0, 100, 1000, 100, "北門路", [40, 92]],
  [0, 255, 1000, 255, "大學路", [40, 247]],
  [0, 480, 1000, 480, "中山路", [40, 472]],
  [0, 650, 1000, 650, "站前路", [40, 642]],
  [250, 0, 250, 700, "夜市路", [258, 30]],
  [450, 0, 450, 700, "校園路", [458, 30]],
  [790, 0, 790, 700, "民生路", [798, 30]],
  [930, 0, 930, 700, "東街", [938, 30]],
];

const LANDMARKS = [
  // [x, y, w, h, 顏色, 文字]
  [480, 280, 280, 180, "#f3ead7", "🏫 大學"],
  [40, 290, 190, 170, "#d6ebcd", "🌳 公園"],
  [280, 665, 160, 35, "#e3e6f0", "🚉 車站"],
  [810, 120, 100, 115, "#e8e2f0", "🏥 醫院"],
];

function el(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

export function createMap(svg, { stores, onPick, onStoreClick }) {
  svg.innerHTML = "";

  // 背景：街道與地標
  const base = el("g", {}, svg);
  for (const [x, y, w, h, fill, label] of LANDMARKS) {
    el("rect", { x, y, width: w, height: h, rx: 14, fill }, base);
    el("text", { x: x + 12, y: y + 26, class: "landmark-label" }, base).textContent = label;
  }
  for (const [x1, y1, x2, y2, name, [lx, ly]] of STREETS) {
    el("line", { x1, y1, x2, y2, class: "street", "stroke-width": 16 }, base);
    el("text", { x: lx, y: ly, class: "street-label" }, base).textContent = name;
  }

  const routeLayer = el("g", {}, svg);
  const storeLayer = el("g", {}, svg);
  const userLayer = el("g", {}, svg);

  // 店家圖釘
  const pins = new Map();
  for (const s of stores) {
    const g = el("g", { class: "store-pin", transform: `translate(${s.x} ${s.y})`, tabindex: 0 }, storeLayer);
    el("title", {}, g).textContent = s.name;
    const circle = el("circle", { r: 13, fill: COLORS.neutral }, g);
    const text = el("text", { x: 19, y: 7 }, g);
    text.textContent = s.name;
    g.addEventListener("click", (e) => {
      e.stopPropagation();
      onStoreClick?.(s.id);
    });
    pins.set(s.id, { g, circle });
  }

  // 你的位置
  const user = el("g", {}, userLayer);
  el("circle", { r: 22, fill: "#2563eb", opacity: 0.18 }, user);
  el("circle", { r: 9, fill: "#2563eb", stroke: "#fff", "stroke-width": 3 }, user);
  const userLabel = el("text", { x: 14, y: -12, class: "landmark-label" }, user);
  userLabel.textContent = "你在這裡";

  // 點地圖移動位置
  svg.addEventListener("click", (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    onPick?.({ x: Math.round(p.x), y: Math.round(p.y) });
  });

  return {
    setUser(pos) {
      user.setAttribute("transform", `translate(${pos.x} ${pos.y})`);
    },

    // statusById: { storeId: "in" | "low" | "out" }；傳 null 代表全部用預設顏色
    setStatus(statusById) {
      for (const [id, { g, circle }] of pins) {
        const st = statusById ? statusById[id] || "out" : "neutral";
        circle.setAttribute("fill", COLORS[st]);
        g.classList.toggle("dim", st === "out");
      }
    },

    highlight(id) {
      for (const [sid, { g }] of pins) g.classList.toggle("active", sid === id);
    },

    // stops：依序要去的店家
    setRoute(from, stops) {
      routeLayer.innerHTML = "";
      if (!stops?.length) return;
      const points = [from, ...stops].map((p) => `${p.x},${p.y}`).join(" ");
      el("polyline", { points, class: "route" }, routeLayer);
      stops.forEach((s, i) => {
        el("circle", { cx: s.x, cy: s.y - 26, r: 11, fill: "#0f766e" }, routeLayer);
        const t = el("text", { x: s.x, y: s.y - 22, "text-anchor": "middle", class: "route-no" }, routeLayer);
        t.textContent = String(i + 1);
      });
    },
  };
}
