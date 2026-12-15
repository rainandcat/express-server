# 前端

- 接手時由 [根目錄指引](../../AGENTS.md) 進入 [階段計畫](../../AGENT-LOOP.md)，並核對 [設定 API 契約](../../packages/contracts/README.md)。
- 使用 Vue 3、Composition API、TypeScript、Vue Router、Pinia 及 Element Plus。API 呼叫集中在 `src/resource/`，由 Vite 將 `/api` 請求代理給 Express。
- 從根目錄執行 `npm run test:unit -- --run` 和 `npm run test:e2e`。操作流程以瀏覽器測試搭配真正的 API 和獨立資料檔驗證。
