# 後端

- 接手時由 [根目錄指引](../../AGENTS.md) 進入 [階段計畫](../../AGENT-LOOP.md)，並核對 [設定 API 契約](../../packages/contracts/README.md)。
- `src/projects.ts` 定義專案和環境路由，`src/settings.ts` 管理有型別的設定及交易。舊 JSON 遷移由 `src/database.ts` 處理。
- 從根目錄執行 `npm run test:http`，會啟動獨立 PostgreSQL 容器。啟動參數可參考 [.env.example](.env.example)。
