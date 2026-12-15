# JSON Config Manager

用表格搜尋與修改巢狀 JSON 設定。以網站文案為例，使用者可以直接搜尋 `messages.welcome` 或修改 `menu.page[0]`，無須手動編輯整份檔案。

## 本機啟動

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

1. 在首頁搜尋 `menu.page`，觀察陣列如何展開成可編輯的路徑。
2. 點選 **Create resource**，貼上 `{"key":"messages.greeting","value":"Hello Taipei"}` 並儲存。再次新增相同資料，展示 409 錯誤與原值保留。
3. 回到 **Resources**，搜尋 `greeting`，點選 **Edit**。重新整理頁面後修改文案並儲存。搜尋新文案，刪除這筆示範資料，再清空搜尋確認結果。
4. 執行 `npm test` 展示並行請求與交易回滾。測試會自動使用一個新的本機 PostgreSQL 容器。

## API

| 方法與路徑 | 請求或用途 | 成功狀態 |
| --- | --- | --- |
| GET /resources | 取得展開的 key、value 清單 | 200 |
| POST /resources | `{"key":"messages.greeting","value":"Hello"}` | 201 |
| PUT /resources/messages.greeting | `{"value":"Hi"}` | 200 |
| DELETE /resources/messages.greeting | 刪除單一值 | 204 |
| GET /download/example | 下載 Excel 範例 | 200 |

鍵名可用英數、底線與連字號，路徑最長 256 字元。接受字串或有限數字，父層必須存在。陣列只能從尾端新增，刪除後索引會重排。格式錯誤回傳 400，找不到路徑回傳 404，重複新增或覆寫容器回傳 409，檔案存取失敗回傳 500。

## 設計取捨

- 控制器負責 HTTP，service 使用舊資料的路徑規則，repository 以 Prisma 和 PostgreSQL 讀寫。
- 每個環境的舊設定存為一份 JSONB。交易先鎖定該環境的資料列，再讀取及修改，保留陣列順序與既有路徑語意，並避免多個 API 程序各自覆蓋。
- 匯入在空白環境一次寫入資料與輸入檔雜湊。重跑相同檔案會略過。損壞或不符規格的輸入會在寫入前中止，修正輸入後即可重試。比對若失敗，保留原檔，並在新建的本機資料庫重新演練。
- 認證在 Express 讀取最新專案角色，每次寫入均檢查權限。存取權杖留在前端記憶體，刷新權杖透過 HttpOnly cookie 傳送。

## 驗證

`npm test` 依序執行 Node.js HTTP 整合測試和 Vitest 前端邏輯測試。首次執行完整驗證前，先用 `npx playwright install chromium` 安裝 Playwright 的瀏覽器，再執行 `npm run verify`。前端建置產物位於 `apps/web/dist/`。正式部署時需另行設定 API 反向代理與 Vue Router 的 history fallback。
