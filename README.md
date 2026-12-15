# JSON Config Manager

用表格搜尋與修改巢狀 JSON 設定。以網站文案為例，使用者可以直接搜尋 `messages.welcome` 或修改 `menu.page[0]`，無須手動編輯整份檔案。

## 本機啟動

使用 Node.js 22（測試版本 22.14.0），在專案根目錄執行 `npm ci`。開兩個終端機分別執行 `npm run server` 和 `npm run dev`，開啟 http://localhost:8666 。Vite 會把 `/api` 開頭的請求轉給 3030 埠的 Express，並移除前綴。

## 三分鐘展示

1. 在首頁搜尋 `menu.page`，觀察陣列如何展開成可編輯的路徑。
2. 點選 **Create resource**，貼上 `{"key":"messages.greeting","value":"Hello Taipei"}` 並儲存。再次新增相同資料，展示 409 錯誤與原值保留。
3. 回到 **Resources**，搜尋 `greeting`，點選 **Edit**。重新整理頁面後修改文案並儲存。搜尋新文案，刪除這筆示範資料，再清空搜尋確認結果。
4. 執行 `npm test` 展示並行請求與寫入失敗測試。測試使用獨立暫存資料。手動示範預設會修改 `apps/api/mockData/DB.json`，也可複製該檔並在 `apps/api/.env` 設定 `CONFIG_DATA_FILE` 指向副本。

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

- 路由與控制器負責 HTTP，`dataProcessing.js` 處理路徑與資料規則，`fileAsync.js` 負責檔案讀寫。測試可以替換儲存位置。
- 若兩個請求都先讀到同一份舊檔，再各自寫回，後寫入的請求可能抹掉先前的變更。單一 Node.js 行程內以 Promise 佇列依序完成讀取、修改、寫入。先寫入同目錄暫存檔，替換成功才回覆。失敗請求不會中斷後續佇列。
- 每次修改都會重寫整份 JSON，適合小型本機設定。多行程部署可改用具交易能力的資料庫。多人編輯相同欄位仍會以最後寫入為準，可加上版本檢查避免覆寫過期資料。
- 目前沒有登入、權限管理或異動紀錄，僅供本機示範。

## 驗證

`npm test` 依序執行 Node.js HTTP 整合測試和 Vitest 前端邏輯測試。首次執行完整驗證前，先用 `npx playwright install chromium` 安裝 Playwright 的瀏覽器，再執行 `npm run verify`。前端建置產物位於 `apps/web/dist/`。正式部署時需另行設定 API 反向代理與 Vue Router 的 history fallback。
