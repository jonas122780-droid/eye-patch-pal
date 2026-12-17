# 亮眼小隊（EyePatchPal）部署與維護說明

本專案採純原生 HTML5 + CSS3 + ES6+ JavaScript 實作，**無須任何 npm build 或打包流程**，可直接部署至 GitHub Pages（支援子目錄路徑），並搭配 Google Apps Script（GAS）與 Google 試算表實現父母雙裝置同步。

---

## 1. 專案檔案清單

```text
.
├── index.html          # 單頁應用程式主框架（三頁籤、彈窗、CDN 載入 Chart.js 與 SheetJS）
├── manifest.json       # PWA 設定檔（相對路徑，支援 iOS / Android 加入主畫面）
├── icon.svg            # 應用程式向量圖示（護眼暖色系眼鏡與星星）
├── sw.js               # Service Worker（離線快取核心靜態檔；略過所有 GAS POST 請求）
├── css/
│   └── style.css       # Mobile-First 響應式樣式與動畫
├── js/
│   ├── storage.js      # LocalStorage 狀態管理、GAS CORS 安全同步引擎、備份合併／覆蓋
│   ├── timer.js        # 時間戳記鎖屏安全計時器與跨裝置接力狀態
│   ├── charts.js       # 醫師 10 秒簡報統計運算與 Chart.js 雙圖表
│   ├── backup.js       # .ics 行事曆匯出、SheetJS (.xlsx) 與 JSON 備份匯出／匯入解析
│   └── app.js          # UI 渲染、事件綁定、頁籤切換與 Service Worker 註冊
├── gas/
│   └── Code.gs         # Google Apps Script 後端 API（貼入 Google 試算表部署）
├── SPEC.md             # 完整系統規格書
└── DEPLOY.md           # 本部署說明文件
```

---

## 2. Google Apps Script（雙裝置雲端同步）部署步驟

1. 建立一份新的 Google 試算表（例如命名為「亮眼小隊紀錄」）。
2. 點擊上方選單 **「擴充功能」→「Apps Script」**。
3. 將 `gas/Code.gs` 內容完整貼入編輯器，並將頂部的 `const FAMILY_PIN = "1234";` 修改為您家專屬的 PIN 碼後存檔。
4. 點擊右上角 **「部署」→「新增部署作業」**：
   - 選取類型：**網頁應用程式**
   - 執行身分：**我**
   - 誰可以存取：**所有人**
5. 授權完成後，複製產生的 `https://script.google.com/macros/s/.../exec` 網址。
6. 在父母雙方的手機開啟 APP → 右上角齒輪「設定與雙裝置同步」→ 填入網址、家庭 PIN 碼與各自的裝置稱呼（如 `爸爸手機`、`媽媽手機`）→ 點擊 **「🔄 測試連線並立即同步」**。
   - 首次同步會自動建立 `Settings`、`ActiveSession`、`PatchingLogs`、`ClinicVisits` 四張工作表。

---

## 3. GitHub Pages 靜態網頁部署步驟

1. 將本專案完整推送至您的 GitHub Repository（例如 `eye-patch-pal`）。
2. 進入 GitHub Repository 的 **Settings → Pages**：
   - Source 選擇 **Deploy from a branch**
   - Branch 選擇 `main`（或預設主分支）與 `/ (root)`，點擊 **Save**。
3. 約 1～2 分鐘後即可透過 `https://<你的帳號>.github.io/<倉庫名稱>/` 存取。
   - 本專案所有內部路徑皆使用相對路徑（`./`），可直接正常運作於子目錄環境。
4. **加入手機主畫面（PWA 安裝）**：
   - **iOS Safari**：開啟網址 → 點擊底部「分享」按鈕 →「加入主畫面」。
   - **Android Chrome**：開啟網址 → 點擊右上角選單 →「安裝應用程式」或「加到主畫面」。

---

## 4. 日後更新版本的注意事項（重要！）

由於 `sw.js` 會快取核心 HTML / CSS / JS 檔案以支援離線開啟，**每次修改並推送新版程式碼到 GitHub Pages 前，請務必更新 `sw.js` 頂部的快取版本號**：

```javascript
// 開啟 sw.js，將版本號遞增（例如 v1.0.0 -> v1.0.1）
const CACHE_VERSION = 'eyepatchpal-v1.0.1';
```

更新版本號後，瀏覽器在下次連線開啟 APP 時會自動安裝新版 Service Worker 並清除舊快取。
