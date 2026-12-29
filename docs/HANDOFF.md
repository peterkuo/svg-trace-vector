# svg-trace-vector 接手紀錄

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**

## 目標與發布規格

- **產品名稱**：向量追蹤器 Vector Tracer（9 人陪審團公投榜 Top 100 #096｜攝影設計與繪畫工藝）
- **專案資料夾／儲存庫／Pages 路徑**：`svg-trace-vector`
- **預計公開網址**：`https://peterkuo.github.io/svg-trace-vector/`
- **目前版號**：`v001 · Beta`（`version.js` 為 `const RELEASE = 'v001';`）
- **可見性與分支**：公開 GitHub Pages、`main` 分支根目錄（尚無遠端儲存庫，**嚴守 GH 單線解耦規範，待 GH 發布員建倉推送**）
- **英文 About 建議**：`Pure-frontend bitmap to SVG vectorizer. Trace PNG/JPG logos, line art, and sketches into clean Bezier paths locally with zero uploads.`

## 施工前查核與適用條件

- **查核日期**：2026-12-26
- **對照規範**：`webapp-kit/AGENTS.md`、`START.md`、`publishing.md`、`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`
- **裝置與硬體**：全裝置工具（桌面 1280×800 雙欄工作台、手機 390×844 單欄垂直版面）；無需特殊硬體權限，免登入、零廣告、零後端。
- **R053 分享歸類**：成果／參數型工具 → 分享按鈕置於主控制區（原生分享／複製參數摘要與 `#` 配方連結）。
- **R100 頂列減肥**：語言選單收進「？」說明視窗頂端，主頁頂列只留標題、`v001 · Beta by TaiOne` 與 `?` 按鈕。
- **R098／R099**：Toast 使用 `popover="manual"` Top Layer；「重設」支援 4.5 秒可點擊 **復原（Undo）**。
- **18 語系與目錄名稱**：`locales.js` 實作完整 18 語系 UI（繁中與英文精磨、阿拉伯文 RTL），`tools/directory-names.json` 已填妥 18 語系名稱並通過驗證。

## 檔案分工與快取／離線機制

- `index.html`、`style.css`：無印草稿紙風格介面、棋盤／淺／深底色切換、對照分割滑桿、進階折疊面板。
- `tracer.js`：純前端零依賴向量追蹤引擎（Otsu、積分圖自適應補光、迭代 BFS 去雜點、右轉消鞍點輪廓追蹤、Taubin 平滑、銳角鎖定、迭代 RDP、三次貝茲擬合、Median-cut + k-means 彩色分層與四角自動去背）。
- `samples.js`：4 組程式繪製內建範例（葉片標誌、手繪草圖、幾何徽章、彩色貼紙），零外部素材與版權風險。
- `app.js`：介面控制、拖放／剪貼簿貼上／檔案讀取、安全縮放（512/800/1200 px）、安全 SVG DOM 渲染、節點疊層檢視、下載／複製／分享 SVG、安全 `localStorage`（`svg-trace-vector:prefs`，僅存偏好設定不存圖片）。
- `sw.js`、`download.js`、`site.js`、`versions.js`：雙快取模式隔離（瀏覽器自動查版 vs 安裝版手動更新）、離線單檔固定版號、GoatCounter 固定路徑 `/svg-trace-vector/`（限正式站連線）。
- `offline.html`：由 `node tools/prepare-preview.mjs` 建置，內嵌完整引擎與範例，離線 `file://` 可直接操作。

## 預覽編號與歷史版本

- 本輪預覽與首次交付版號：`v001`（畫面顯示 `v001 · Beta`）。
- `history/index.json` 為 `[]`（首發尚無舊版），`tools/blocked-versions.json` 為 `[]`。

## 共用測試清單與 GH 發布狀態

- **Local 測試清單**：已於 `webapp-kit` 登記 `svg-trace-vector` 並刷新 `webApps.html`（結果見本輪收尾回報）。
- **GitHub 建倉與 Pages**：**待 GH 發布員單線執行**（未執行 `gh repo create`、未修改 `webApps`）。

## 驗證結果與指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

- **靜態與單元測試**（2026-12-26）：
  - `node tools/prepare-preview.mjs`：`Preview v001`（`offline.html` 與來源同步）。
  - `node --check`：所有 `.js` 零語法錯誤。
  - `node --test tools/verify.mjs`：**21 / 21 通過**（0 fail、0 skip，含 18 語系完整度與目錄名稱驗證、GoatCounter 隱私隔離、雙快取模式、歷史封存防護、無孤兒控制項、方形 4 節點銳角鎖定、圓環三次貝茲＋孔洞、雜點過濾／補光與彩色 k-means++ 分層去背）。
  - `webapp-kit/tools/stability-lint.mjs svg-trace-vector --strict`：**0 error(s), 0 warn(s)**。
- **無頭瀏覽器實測（Playwright + Microsoft Edge，暫存腳本已清除）**：
  - 桌面 `1280×800` 與手機 `390×844`：`en` / `zh-TW` / `de` / `ar`（RTL）全部 `overflowX=0`、全可見控件 Hit-Test 無遮擋、主按鈕與行動端觸控區 ≥ 44px、**0 `console.error` / 0 `pageerror` / 0 失敗請求**。
  - 核心流程：Leaf Mark 預設繪製、Ink Sketch 自適應補光、Monogram 幾何徽章、Color Sticker 彩色分層與自動去背、Outline 線框與 Advanced 節點疊層顯示（`toggleAttribute('hidden', ...)` 已修復）、縮放 100%↔150%、Reset＋Undo 復原 Toast、SVG 下載觸發、合成 PNG 上傳追蹤、Help 對話框語系切換。
  - 韌性測試：損毀 `localStorage` JSON 安全復原零錯誤；獨立 `file://` 開啟 `offline.html` 完整互動零錯誤。
- **視覺抽檢**：已目視檢查桌面彩色對照、桌面中文上傳圓形前後對比、手機 `390×844` 首屏中文版面截圖。

## 已知限制與下一步

- 極複雜的連續漸層照片建議先提高色彩數或於單色模式調整門檻／草圖補光；本工具定位於 Logo、線稿、草圖與扁平貼紙（80/20 核心場景）。
- 實機 iOS Safari / Android Chrome 主畫面安裝與 Siri／剪貼簿體驗待發布後實機抽測。
- 轉正（移除 `Beta` 標記）前須依規範通過 5 角色黑盒假人驗貨（Persona QA）。
- **下一步**：交由 **GH 發布員**單線執行 `gh repo create`（`peterkuo/svg-trace-vector`，public）、推送 `main`、啟用 Pages、線上驗收與投遞 `directory-queue`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T18:48:46.181Z
- **GitHub 儲存庫**：https://github.com/peterkuo/svg-trace-vector（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/svg-trace-vector/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs svg-trace-vector --sync --queue` 投遞至 `webApps` 待合批收錄。

## v002 手機點按範圍

保留次要按鈕外觀，調整 44px 點按範圍與間距。回歸時實際展開收合區，檢查中心與四向邊緣是否命中同一按鈕，並測試離線檔。
