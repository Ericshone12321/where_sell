// 購物路線規劃：給一份購物清單，算出要去哪幾家店、照什麼順序走
import { distance, isOpen } from "./util.js";

// 從起點出發、依序經過每家店的總距離最短的順序
function bestRoute(from, stores) {
  if (stores.length > 7) return nearestNeighbor(from, stores); // 店太多時改用近似解
  let best = { order: stores, dist: Infinity };
  const permute = (rest, path, pos, dist) => {
    if (dist >= best.dist) return;
    if (!rest.length) {
      best = { order: path, dist };
      return;
    }
    rest.forEach((s, i) => {
      permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...path, s], s, dist + distance(pos, s));
    });
  };
  permute(stores, [], from, 0);
  return best;
}

function nearestNeighbor(from, stores) {
  const rest = [...stores];
  const order = [];
  let pos = from;
  let dist = 0;
  while (rest.length) {
    rest.sort((a, b) => distance(pos, a) - distance(pos, b));
    const next = rest.shift();
    dist += distance(pos, next);
    order.push(next);
    pos = next;
  }
  return { order, dist };
}

/**
 * @param {string[]} productIds 購物清單
 * @param {object} ctx { products, stores, inventory, user, mode: "fewest" | "cheapest", openOnly }
 */
export function planTrip(productIds, { products, stores, inventory, user, mode, openOnly, now = new Date() }) {
  const productById = Object.fromEntries(products.map((p) => [p.id, p]));
  const candidates = stores.filter((s) => !openOnly || isOpen(s, now));
  const has = (s, pid) => (inventory.stores[s.id].items[pid]?.stock ?? 0) > 0;
  const price = (s, pid) => inventory.stores[s.id].items[pid].price;

  const missing = productIds.filter((pid) => !candidates.some((s) => has(s, pid)));
  const needed = productIds.filter((pid) => !missing.includes(pid));

  let chosen = [];
  if (needed.length && mode === "cheapest") {
    // 每樣東西都去最便宜的店買（價格一樣時選比較近的）
    const set = new Set();
    for (const pid of needed) {
      const best = candidates
        .filter((s) => has(s, pid))
        .sort((a, b) => price(a, pid) - price(b, pid) || distance(user, a) - distance(user, b))[0];
      set.add(best);
    }
    chosen = [...set];
  } else if (needed.length) {
    // 找「最少店家」就能買齊的組合；店家數相同時選總路程最短的
    const useful = candidates.filter((s) => needed.some((pid) => has(s, pid)));
    let best = null;
    for (let mask = 1; mask < 1 << useful.length; mask++) {
      const subset = useful.filter((_, i) => mask & (1 << i));
      if (best && subset.length > best.subset.length) continue;
      if (!needed.every((pid) => subset.some((s) => has(s, pid)))) continue;
      const { dist } = bestRoute(user, subset);
      if (!best || subset.length < best.subset.length || dist < best.dist) best = { subset, dist };
    }
    chosen = best.subset;
  }

  // 每樣東西分配到已選店家中最便宜的那間
  const byStore = new Map(chosen.map((store) => [store.id, { store, items: [], subtotal: 0 }]));
  for (const pid of needed) {
    const store = chosen.filter((s) => has(s, pid)).sort((a, b) => price(a, pid) - price(b, pid))[0];
    const stop = byStore.get(store.id);
    stop.items.push({ product: productById[pid], price: price(store, pid) });
    stop.subtotal += price(store, pid);
  }

  // 沒分到東西的店就不用去，剩下的店重新排出最短路線
  const visit = [...byStore.values()].filter((st) => st.items.length);
  const { order, dist } = bestRoute(user, visit.map((st) => st.store));

  return {
    stops: order.map((s) => byStore.get(s.id)),
    missing: missing.map((pid) => productById[pid]),
    totalPrice: visit.reduce((sum, st) => sum + st.subtotal, 0),
    totalDistance: dist,
  };
}
