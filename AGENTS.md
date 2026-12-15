# express-server

- 開始前讀取 [AGENT-LOOP.md](AGENT-LOOP.md)，依指定階段的 SPEC、PLAN 和驗收項目工作。
- 使用 Node.js 22。在根目錄執行 `npm ci`，並以 `npm run server`、`npm run dev` 分別啟動後端與前端。
- 用 `npm test` 跑 HTTP 與前端單元測試。完整驗收用 `npm run verify`，瀏覽器依賴由 `npx playwright install chromium` 安裝。
- 修改對外行為時同步更新 [目前的設定 API 契約](packages/contracts/README.md)。維護階段驗收紀錄與 [INTERVIEW.md](INTERVIEW.md)。
- HTTP 與瀏覽器測試各自建立測試資料檔。手動驗證寫入時使用 `CONFIG_DATA_FILE` 指定副本，驗證結束後可重新從原檔複製以重設。
