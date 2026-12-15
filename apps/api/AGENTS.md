# 後端

- 接手時由 [根目錄指引](../../AGENTS.md) 進入 [階段計畫](../../AGENT-LOOP.md)，並核對 [設定 API 契約](../../packages/contracts/README.md)。
- 路由與控制器處理 HTTP，`utils/dataProcessing.js` 處理設定語意，`utils/fileAsync.js` 處理持久化及寫入順序。
- 從根目錄執行 `npm run test:http`。使用 `createApp(createStore(file))` 注入各測試的暫存資料檔。啟動參數可參考 [.env.example](.env.example)。
