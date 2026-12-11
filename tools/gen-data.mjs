// 產生模擬資料：node tools/gen-data.mjs data
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2];
mkdirSync(out, { recursive: true });

// 固定亂數種子，每次產生結果相同
let seed = 20261211;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const categories = [
  { id: "electronic", name: "電子材料", icon: "🔌" },
  { id: "stationery", name: "文具", icon: "✏️" },
  { id: "hardware", name: "五金工具", icon: "🔧" },
  { id: "3c", name: "3C 配件", icon: "🔋" },
  { id: "daily", name: "日用品", icon: "🧻" },
  { id: "health", name: "藥妝保健", icon: "🩹" },
];

// [id, 名稱, 分類, 基本價格, 關鍵字]
const rawProducts = [
  ["p01", "Arduino Uno 開發板", "electronic", 450, "arduino uno 開發板 單晶片"],
  ["p02", "ESP32 開發板", "electronic", 280, "esp32 wifi 藍牙 開發板"],
  ["p03", "麵包板 830 孔", "electronic", 60, "麵包板 breadboard"],
  ["p04", "杜邦線 公對公 40 條", "electronic", 45, "杜邦線 跳線 jumper"],
  ["p05", "10kΩ 電阻 (20 入)", "electronic", 20, "電阻 resistor 10k"],
  ["p06", "5mm LED 紅色 (10 入)", "electronic", 25, "led 燈 紅"],
  ["p07", "LM7805 穩壓 IC", "electronic", 15, "7805 穩壓 ic 電源"],
  ["p08", "HC-SR04 超音波感測器", "electronic", 55, "超音波 感測器 sensor hc-sr04"],
  ["p09", "SG90 伺服馬達", "electronic", 70, "伺服 馬達 servo sg90"],
  ["p10", "銲錫絲 0.8mm", "electronic", 120, "銲錫 焊錫 solder"],
  ["p11", "自動鉛筆 0.5", "stationery", 60, "鉛筆 自動筆"],
  ["p12", "原子筆 黑色", "stationery", 15, "原子筆 筆 黑"],
  ["p13", "修正帶", "stationery", 45, "修正帶 立可帶"],
  ["p14", "A4 影印紙 500 張", "stationery", 130, "a4 紙 影印紙"],
  ["p15", "方格筆記本", "stationery", 35, "筆記本 本子 方格"],
  ["p16", "螢光筆 (5 色)", "stationery", 75, "螢光筆 畫重點"],
  ["p17", "釘書機", "stationery", 90, "釘書機 訂書機"],
  ["p18", "便利貼", "stationery", 30, "便利貼 memo"],
  ["p19", "精密螺絲起子組", "hardware", 180, "螺絲起子 起子 工具"],
  ["p20", "電工膠帶", "hardware", 25, "膠帶 絕緣 電火布"],
  ["p21", "熱熔膠槍", "hardware", 150, "熱熔膠 膠槍"],
  ["p22", "熱熔膠條 (10 支)", "hardware", 40, "熱熔膠 膠條"],
  ["p23", "尖嘴鉗", "hardware", 160, "鉗子 尖嘴鉗"],
  ["p24", "AB 膠", "hardware", 65, "ab膠 黏著劑 膠水"],
  ["p25", "束線帶 (100 入)", "hardware", 50, "束線帶 紮帶"],
  ["p26", "電烙鐵 30W", "hardware", 250, "烙鐵 焊接 銲接"],
  ["p27", "USB-C 充電線 1m", "3c", 150, "usb type-c 充電線 傳輸線"],
  ["p28", "行動電源 10000mAh", "3c", 590, "行動電源 充電寶"],
  ["p29", "HDMI 線 1.5m", "3c", 180, "hdmi 線 螢幕"],
  ["p30", "隨身碟 64GB", "3c", 220, "隨身碟 usb 碟"],
  ["p31", "有線耳機", "3c", 250, "耳機"],
  ["p32", "無線滑鼠", "3c", 350, "滑鼠 mouse"],
  ["p33", "衛生紙 (12 包)", "daily", 160, "衛生紙 面紙"],
  ["p34", "洗衣精 2L", "daily", 150, "洗衣精 洗衣"],
  ["p35", "垃圾袋 (中)", "daily", 50, "垃圾袋"],
  ["p36", "折疊傘", "daily", 199, "雨傘 傘"],
  ["p37", "AA 乾電池 (4 入)", "daily", 60, "電池 3號 aa"],
  ["p38", "延長線 4 孔", "daily", 280, "延長線 插座"],
  ["p39", "OK 繃 (20 片)", "health", 40, "ok繃 繃帶 傷口"],
  ["p40", "口罩 (50 入)", "health", 120, "口罩 醫療"],
  ["p41", "酒精乾洗手", "health", 80, "酒精 乾洗手 消毒"],
  ["p42", "防曬乳", "health", 320, "防曬"],
  ["p43", "護唇膏", "health", 99, "護唇膏 唇膏"],
];
const products = rawProducts.map(([id, name, category, basePrice, keywords]) => ({ id, name, category, basePrice, keywords }));

// carries：分類 → 有賣該分類商品的機率；extra：一定有賣的單品
const stores = [
  { id: "s01", name: "北門電子材料行", x: 180, y: 150, address: "北門路 12 號", open: "09:30", close: "19:00", closedDays: [0], priceFactor: 0.95,
    carries: { electronic: 1, hardware: 0.5 } },
  { id: "s02", name: "東街電子零件", x: 760, y: 190, address: "東街 88 號", open: "10:00", close: "20:00", closedDays: [], priceFactor: 1.0,
    carries: { electronic: 0.75, "3c": 0.5 } },
  { id: "s03", name: "創客工坊", x: 560, y: 520, address: "大學路 3 巷 5 號", open: "13:00", close: "21:00", closedDays: [1], priceFactor: 1.15,
    carries: { electronic: 0.6, hardware: 0.75 } },
  { id: "s04", name: "巷口五金行", x: 300, y: 430, address: "中山路 45 號", open: "08:00", close: "18:30", closedDays: [0], priceFactor: 0.9,
    carries: { hardware: 1, daily: 0.5 } },
  { id: "s05", name: "好學文具", x: 470, y: 300, address: "大學路 21 號", open: "09:00", close: "21:30", closedDays: [], priceFactor: 0.9,
    carries: { stationery: 1, electronic: 0.15 } },
  { id: "s06", name: "校園書局", x: 610, y: 360, address: "校園內活動中心 1F", open: "08:30", close: "17:30", closedDays: [0, 6], priceFactor: 0.85,
    carries: { stationery: 0.8, "3c": 0.3 } },
  { id: "s07", name: "日日生活百貨", x: 860, y: 450, address: "民生路 200 號", open: "10:00", close: "22:00", closedDays: [], priceFactor: 1.0,
    carries: { daily: 1, stationery: 0.4, health: 0.4, "3c": 0.3, hardware: 0.2 } },
  { id: "s08", name: "綠葉藥妝", x: 690, y: 610, address: "民生路 66 號", open: "09:00", close: "22:00", closedDays: [], priceFactor: 1.05,
    carries: { health: 1, daily: 0.5 } },
  { id: "s09", name: "3C 配件屋", x: 380, y: 610, address: "站前路 9 號", open: "11:00", close: "22:00", closedDays: [], priceFactor: 0.95,
    carries: { "3c": 1, electronic: 0.15 }, extra: ["p37"] },
  { id: "s10", name: "轉角便利商店", x: 520, y: 190, address: "大學路 1 號", open: "00:00", close: "24:00", closedDays: [], priceFactor: 1.25,
    carries: {}, extra: ["p12", "p18", "p33", "p36", "p37", "p27", "p39", "p40", "p41"] },
  { id: "s11", name: "夜市雜貨批發", x: 120, y: 560, address: "夜市路 2 號", open: "17:00", close: "24:00", closedDays: [3], priceFactor: 0.8,
    carries: { daily: 0.6, stationery: 0.4, "3c": 0.4, hardware: 0.3 } },
];

const inventory = { updatedAt: "2026-12-11T09:00:00+08:00", stores: {} };
for (const s of stores) {
  const items = {};
  for (const p of products) {
    const chance = s.extra?.includes(p.id) ? 1 : s.carries[p.category] ?? 0;
    if (rand() >= chance) continue;
    const price = Math.round((p.basePrice * s.priceFactor * (0.9 + rand() * 0.25)) / 5) * 5;
    const r = rand();
    const stock = r < 0.18 ? 0 : r < 0.38 ? 1 + Math.floor(rand() * 3) : 4 + Math.floor(rand() * 40);
    items[p.id] = { price, stock };
  }
  const minutesAgo = Math.floor(rand() * 300);
  inventory.stores[s.id] = {
    lastChecked: new Date(Date.parse(inventory.updatedAt) - minutesAgo * 60000).toISOString(),
    items,
  };
  delete s.carries;
  delete s.extra;
  delete s.priceFactor;
}

const write = (name, data) => writeFileSync(join(out, name), JSON.stringify(data, null, 2) + "\n");
write("products.json", { categories, products });
write("stores.json", { stores });
write("inventory.json", inventory);

// 簡單統計
for (const s of stores) console.log(s.name, Object.keys(inventory.stores[s.id].items).length, "items");
for (const p of products) {
  const n = stores.filter((s) => inventory.stores[s.id].items[p.id]?.stock > 0).length;
  if (n === 0) console.log("沒有任何店有貨:", p.name);
}
