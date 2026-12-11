# 哪裡有賣？附近店家庫存查詢

網際網路應用研究 期末專題。

🔗 網站：https://ericshone12321.github.io/where_sell/

想買的東西常常不是每家店都有，只好一家一家跑。這個網站能查附近哪些店有賣、還有沒有貨，也能把整份購物清單排成最少店家、最短路程的路線。

> 店家、商品、庫存都是**模擬資料**，地圖也是虛構的城鎮。

## 功能

| 功能 | 說明 |
|---|---|
| 🔍 查詢商品 | 用關鍵字或分類找商品，顯示有貨的店家數和最低價 |
| 🏪 店家比較 | 列出每家店的庫存狀態、價格、距離、步行時間、營業時間，可依距離或價格排序 |
| 🗺️ 地圖 | 用顏色標出有貨、少量、缺貨的店家；點地圖可以移動「你的位置」 |
| 🛒 購物清單規劃 | 「少跑幾家店」或「總價最便宜」兩種模式，算出要去哪幾家店、走哪條路線 |
| 🛍️ 網購備案 | 附近買不到的東西，直接附上蝦皮、露天、PChome 的搜尋連結 |
| 📶 網路資訊 | 顯示連線類型、DNS/TCP/TLS 耗時、每個資料檔的請求時間與傳輸量，可以模擬伺服器延遲 |
| ✈️ 離線可用 | 用 Service Worker 快取網頁和資料，斷網時也能打開，並提醒資料可能不是最新的 |

## 技術

- 純 HTML、CSS、JavaScript（ES Modules），不需要任何框架或安裝套件
- 資料用 JSON 檔放在 `data/`，前端用 `fetch()` 讀取，模擬呼叫後端 API
- 地圖用 SVG 自己畫，不依賴外部地圖服務
- 瀏覽器 API：Fetch、Performance（Navigation／Resource Timing）、Network Information、Service Worker、Cache Storage、localStorage

## 檔案結構

```
index.html          主頁面
css/style.css       樣式（含手機版）
js/app.js           主程式：畫面與事件
js/api.js           讀取資料、記錄請求耗時、離線備援
js/map.js           SVG 地圖
js/planner.js       購物路線規劃演算法
js/network.js       網路資訊分頁
js/util.js          距離、營業時間等小工具
sw.js               Service Worker（離線快取）
data/*.json         模擬的商品、店家、庫存資料
tools/gen-data.mjs  產生模擬資料的腳本
```

## 在自己電腦上執行

網頁用 `fetch()` 讀資料，直接雙擊 `index.html` 會被瀏覽器擋下，要開一個本機伺服器：

```powershell
python -m http.server 8000
```

然後用瀏覽器打開 http://localhost:8000 。

想改模擬資料，可以編輯 `tools/gen-data.mjs` 再重新產生（需要 Node.js）：

```powershell
node tools/gen-data.mjs data
```

## 架到 GitHub Pages

1. 在 GitHub 建一個新的 repository（例如 `where_sell`），設為 Public。
2. 在這個資料夾執行：
   ```powershell
   git init
   git add .
   git commit -m "第一版"
   git branch -M main
   git remote add origin https://github.com/你的帳號/where_sell.git
   git push -u origin main
   ```
3. 到 repository 的 **Settings → Pages**，Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾選 `/ (root)`，按 Save。
4. 等一到兩分鐘，網站就會出現在 `https://你的帳號.github.io/where_sell/`。
