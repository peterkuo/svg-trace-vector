# svg-trace-vector 專案規則

此為獨立的 GitHub Pages Web App（**向量追蹤器 Vector Tracer**，Top 100 #096）。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新，再依序讀本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先完整讀完第一層「願景／憲法／真人原話」與第二層「給人看的技術真相」）、`docs/RIGHTS.md` 和 Git 工作區。
- 編輯或預覽前執行 `node tools/prepare-preview.mjs`，再跑 `node --test tools/verify.mjs` 與產品測試；以 `node tools/preview.mjs` 預覽。
- **新 App 首發 GH 單線解耦**：本專案首發完成本機驗收與 `git commit` 後，由常駐窗口「**GH 發布員**」單線建倉、推送、啟用 Pages 與投遞 `directory-queue`，開發對話不自行執行 `gh repo create`。

## 本專案特有規格

- **產品分類**：攝影設計與繪畫工藝（純前端點陣圖轉 SVG 向量化工具，零後端、免登入、零廣告、無 40MB+ AI 模型、無 COOP/COEP 依賴）。
- **核心引擎**：`tracer.js`（純 JavaScript 型別陣列實作：Otsu 自動門檻、積分圖局部自適應補光、迭代 BFS 雜點過濾、右轉消鞍點輪廓追蹤、Taubin 無縮水抗鋸齒平滑、銳角鎖定、迭代 RDP 簡化、三次貝茲擬合、Median-cut + k-means 彩色分層與背景自動偵測移除）。
- **隱私紅線**：圖片 100% 於本機瀏覽器運算，絕不上傳、絕不寫入 `localStorage`（僅存輕量偏好設定）、分享連結僅含追蹤參數配方。
- **Beta 標記**：首版標記 `v001 · Beta`（`version.js` 維持 `'v001'`）；轉正前須通過 Persona QA。
- **R053 分享歸類**：成果／參數型工具 → 分享按鈕位於右側主控制區（原生分享或複製摘要＋參數連結）。
- **裝置優先級**：全裝置工具（桌面 1280×800 雙欄工作台／手機 390×844 單欄垂直緊湊排版，所有按鈕 ≥ 44px 觸控安全區）。
