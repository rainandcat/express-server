# 後端

- 接手時由 [根目錄指引](../../AGENTS.md) 進入 [階段計畫](../../AGENT-LOOP.md)，並核對 [設定 API 契約](../../packages/contracts/README.md)。
- 控制器處理 HTTP，`src/legacyData.ts` 處理巢狀設定語意，`src/repository.ts` 管理 Prisma 交易與資料儲存。
- 從根目錄執行 `npm run test:http`，會啟動獨立 PostgreSQL 容器。啟動參數可參考 [.env.example](.env.example)。
