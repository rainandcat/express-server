# 目前的設定 API 契約

瀏覽器透過 `/api` 呼叫下列路徑。Vite 代理會移除該前綴。機器可讀的契約見 [OpenAPI](openapi.yaml)。

`GET /health` 查詢資料庫連線狀態，回傳 200 或 503，供本機容器判斷服務是否可用。

`POST /auth/login` 接收帳號與密碼，回傳短效 bearer token 並設定 refresh cookie。`POST /auth/refresh` 輪替兩個 token，`POST /auth/logout` 撤銷工作階段，`GET /auth/me` 回傳身分與預設專案角色。

`GET /projects` 回傳登入者可存取的專案與角色。以下設定路徑均以 `/projects/{projectId}/environments/{environmentId}` 為前綴。Viewer 可讀，Editor 與 Admin 可寫入與匯入匯出，只有 Admin 可讀寫 `/projects/{projectId}/members`。未驗證時回傳 401，角色不符時回傳 403。

| 方法 | 路徑 | 成功結果 |
| --- | --- | --- |
| GET | `/settings` | 200，支援 `q`、`value`、`page`、`size` |
| POST | `/settings` | 201，接收 `{ key, type, value }` 並回傳含版本的設定 |
| GET | `/settings/:key` | 200，回傳含版本的設定 |
| PUT | `/settings/:key` | 200，接收 `{ type, value, version }` 並回傳新設定與版本 |
| DELETE | `/settings/:key` | 204，接收 `{ version }` |
| GET | `/example` | 200，下載 `example.xlsx` |
| GET | `/export` | 200，回傳 `{ format: 1, settings: [...] }` |
| POST | `/import?preview=true` | 200，預覽有效筆數及錯誤列 |
| POST | `/import` | 200 或 409，整批套用，或保留全部原值並回報錯誤列 |
| GET | `/settings/:key/history` | 200，從最新版本開始回傳快照、操作者、時間及動作 |
| POST | `/settings/:key/restore` | Admin 專用，接收 `{ version, targetVersion }`，成功後回傳新版本 |
| GET | `/audit` | Admin 專用，依 action、actor、since、until 篩選稽核清單 |
| GET | `/summary` | 200，回傳啟用設定總數及各型別的筆數 |

型別為 String、Number、Boolean 或 JSON。舊 JSON 匯入保留展開後的點號與陣列索引。各設定依 key 獨立儲存及版控，刪除後其他鍵名保留。匯入時更新既有資料需要附上該列目前的 `version`。過期版本回傳 409。
