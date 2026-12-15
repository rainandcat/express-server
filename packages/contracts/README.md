# 目前的設定 API 契約

瀏覽器透過 `/api` 呼叫下列路徑。Vite 代理會移除該前綴。機器可讀的契約見 [OpenAPI](openapi.yaml)。

`POST /auth/login` 接收帳號與密碼，回傳短效 bearer token 並設定 refresh cookie。`POST /auth/refresh` 會輪替兩個 token，`POST /auth/logout` 撤銷工作階段，`GET /auth/me` 回傳身分與角色。Viewer 可讀設定，Editor 與 Admin 可寫入及下載範例，只有 Admin 可讀寫 `/members`。未驗證時回傳 401，角色不符時回傳 403。

| 方法 | 路徑 | 成功結果 |
| --- | --- | --- |
| GET | `/resources` | 200，回傳展開後的 `{ key, value }` 陣列 |
| POST | `/resources` | 201，接收並回傳 `{ key, value }` |
| PUT | `/resources/:key` | 200，接收 `{ value }` 並回傳 `{ key, value }` |
| DELETE | `/resources/:key` | 204 |
| GET | `/download/example` | 200，下載 `example.xlsx` |

設定值為字串或有限數字。支援點號和陣列索引，父層必須存在。陣列從尾端新增，刪除後重新編排索引。物件欄位可依 key 比對。400 表示輸入無效，404 表示路徑不存在，409 表示重複新增或嘗試覆寫容器，500 表示讀寫失敗。錯誤格式為 `{ error }`。
