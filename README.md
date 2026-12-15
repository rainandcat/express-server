# JSON Config Manager

用表格搜尋與修改巢狀 JSON 設定。以網站文案為例，使用者可以直接搜尋 `messages.welcome` 或修改 `menu.page[0]`，無須手動編輯整份檔案。

## 本機啟動

也可以用 [Docker Compose](docs/LOCAL-DEPLOY.md) 啟動已建置的前後端、Nginx 與 PostgreSQL，並驗證本機回復流程。

使用 Node.js 22（測試版本 22.14.0）和 Docker，從專案根目錄安裝依賴與啟動本機資料庫。

```powershell
npm ci
docker run -d --name config-manager-local -p 127.0.0.1:5432:5432 -e POSTGRES_DB=config_manager -e POSTGRES_PASSWORD=local-config -v config-manager-data:/var/lib/postgresql/data postgres:16-alpine
Copy-Item apps/api/.env.example apps/api/.env
npm run db:migrate
npm run db:tool -- seed
npm run db:tool -- import mockData/DB.json
npm run db:tool -- compare mockData/DB.json
```

資料庫啟動後再套用 migration。開兩個終端機分別執行 `npm run server` 和 `npm run dev`，開啟 http://localhost:8666 。Vite 會把 `/api` 請求轉給 3030 埠的 Express。

用 `apps/api/.env` 的 `INITIAL_ADMIN_EMAIL` 與 `INITIAL_ADMIN_PASSWORD` 登入。這組值供本機 seed 使用。Admin 可在 Members 新增本機帳號並指定 Viewer、Editor 或 Admin。使用 HTTPS 的環境可設定 `COOKIE_SECURE=true`。

## 三分鐘展示

完整的三角色與版本衝突情境見 [五分鐘面試演練](docs/INTERVIEW-DEMO.md)。以下步驟可以快速體驗現有的基本操作。

1. 在首頁搜尋 `menu.page`，觀察陣列如何展開成可編輯的路徑。
2. 點選 **Create resource**，貼上 `{"key":"messages.greeting","value":"Hello Taipei"}` 並儲存。再次新增相同資料，展示 409 錯誤與原值保留。
3. 回到 **Resources**，搜尋 `greeting`，點選 **Edit**。重新整理頁面後修改文案並儲存。搜尋新文案，刪除這筆示範資料，再清空搜尋確認結果。
4. 從設定列進入 History，比較兩個版本。Admin 可預覽及還原舊值，再到 Audit 以 Restore 動作篩選。刪除後可由頂層 History 尋找該鍵。
5. 執行 `npm test` 展示並行請求與交易回滾。測試會自動使用一個新的本機 PostgreSQL 容器。

## API

設定路徑包含專案與環境。型別、分頁、批次匯入匯出，以及條件更新的請求格式見 [API 契約](packages/contracts/README.md) 及 [OpenAPI](packages/contracts/openapi.yaml)。

## 設計取捨

- 舊 JSON 保留作為遷移輸入。設定逐鍵儲存，環境與 key 共同組成唯一鍵。交易鎖定環境，確認版本後修改資料，每個設定的版本獨立遞增。
- 匯入在空白環境一次寫入資料與輸入檔雜湊。重跑相同檔案會略過。損壞或不符規格的輸入會在寫入前中止，修正輸入後即可重試。比對若失敗，保留原檔，並在新建的本機資料庫重新演練。
- 認證在 Express 讀取最新專案角色，每次寫入均檢查權限。存取權杖留在前端記憶體，刷新權杖透過 HttpOnly cookie 傳送。

## 驗證

`npm test` 依序執行 Node.js HTTP 整合測試和 Vitest 前端邏輯測試。首次執行完整驗證前，先用 `npx playwright install chromium` 安裝 Playwright 的瀏覽器，再執行 `npm run verify`。前端建置產物位於 `apps/web/dist/`。正式部署時需另行設定 API 反向代理與 Vue Router 的 history fallback。

若 PowerShell 阻擋 npm 的 PowerShell 包裝指令，可使用 `npm.cmd` 與 `npx.cmd` 執行相同命令。

`npm run verify:compose -- --release` 另外會在隔離容器中重設並重跑面試劇本，量測同樣條件下的兩輪 API 讀取，將原始資料寫入 `docs/evidence`。

## 專案文件

- [架構與 ER 圖](docs/ARCHITECTURE.md)
- [API 契約與角色](packages/contracts/README.md)
- [資料與版本設計決策](docs/decisions/0001-settings-and-revisions.md)
- [階段驗收與交接](AGENT-LOOP.md)
- [需求與交付對照](docs/DELIVERY.md)
- [演練、效能量測與畫面證據](docs/evidence/README.md)
- [面試問題與取捨](INTERVIEW.md)
