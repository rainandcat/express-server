# 本機驗收證據

## 面試演練

用 Chromium 和已建置的 Compose 堆疊執行兩次，第二次前先重設示範。驗證同版本並行編輯的 409、草稿保留、Admin 還原、稽核事件，以及 Viewer 在 Production 讀到原值。瀏覽器自動演練分別用時 2.463 秒和 2.533 秒。人工說明順序見 [五分鐘面試演練](../INTERVIEW-DEMO.md)，逐步計時見 [原始紀錄](interview-runs.json)。

## API 讀取量測

Windows、Intel Core i7-13700、24 個邏輯核心、Node.js 22.14.0、Docker Engine 29.6.2、PostgreSQL 16。請求經過本機 loopback、Nginx、Express 及 PostgreSQL。Viewer 讀取含 100 筆合成設定的 Staging，單頁回傳 25 筆。每輪先暖機一次，再以 8 併發送出 200 個 GET 請求。延遲涵蓋讀完整個 HTTP 回應。

| 輪次 | p50 毫秒 | p95 毫秒 | p99 毫秒 | 每秒請求數 | 錯誤 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 6.868 | 10.137 | 18.716 | 1064.61 | 0 / 200 |
| 2 | 6.552 | 9.880 | 10.878 | 1165.43 | 0 / 200 |

原始資料逐筆記錄延遲與 HTTP 狀態。[第 1 輪](benchmark-1.json) · [第 2 輪](benchmark-2.json)。量測範圍為單機與短時間的唯讀負載。

重現方式為安裝專案與 Chromium，從根目錄執行 `npm run verify:compose -- --release`。量測在獨立的 Compose 專案執行，會更新本目錄的 JSON 紀錄。

## 畫面比對

| 視窗寬度 | 淺色 | 深色 |
| --- | --- | --- |
| 390 px | [Dashboard](visual/dashboard-light-390.png) | [Dashboard](visual/dashboard-dark-390.png) |
| 768 px | [Dashboard](visual/dashboard-light-768.png) | [Dashboard](visual/dashboard-dark-768.png) |
| 1440 px | [Dashboard](visual/dashboard-light-1440.png) | [Dashboard](visual/dashboard-dark-1440.png) |

窄螢幕操作另附 [Production 標示與設定列](visual/production-settings-390.png) 及 [JSON 驗證錯誤](visual/editor-invalid-json-390.png)。
