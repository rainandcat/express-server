# 本機容器與回復演練

使用 Docker Compose。第一次啟動時複製根目錄的 `.env.example`，使用獨立的本機密碼。資料庫密碼需使用可直接放進 URL 的字元。

```powershell
Copy-Item .env.example .env
$env:APP_VERSION = git rev-parse --short HEAD
docker compose -p config-manager up --build -d --wait
docker compose -p config-manager ps -a
```

預設從 http://127.0.0.1:8080 開啟。Compose 先等 PostgreSQL 準備好，再由 init 執行 Prisma migration 和 seed。API 健康檢查會查詢資料庫，Nginx 提供前端靜態資源、深層路由 fallback 與 `/api/` 代理。Web 只對本機 loopback 開放。

## 版本與回復

每次建置以 commit 短 SHA 作為 `APP_VERSION`。前後端映像都帶版本標籤，Web 的 `/version.txt` 可核對目前版本。

在同一個 Compose 專案回到前一版時，先確認資料庫 schema 與前一版相容，並保留可驗證的資料庫備份。把 `APP_VERSION` 設為先前已建置的標籤，再以 `docker compose -p config-manager up --no-build -d --wait` 切換。切換使用相同資料庫 volume，驗證既有設定及版本歷史可讀。

`npm run verify:compose` 會在專用的臨時 Compose 專案建置兩個版本標籤，完成瀏覽器登入、寫入、還原、重啟持久化與版本回復。指令結束會清理該臨時專案及它的資料庫 volume。

## 排查

- 服務未就緒時先查看 `docker compose -p config-manager ps -a` 和各服務的 `logs`。init 成功退出代表 migration 與 seed 已完成。
- `/health` 可檢查 Web，`/api/health` 會經過 Nginx、API 與資料庫。
- 登入失敗時核對 init 的環境變數。seed 建立帳號後保留既有密碼，修改初始密碼環境變數不會覆寫帳號。
- 關閉本機服務用 `docker compose -p config-manager down`，資料庫 volume 可在下次啟動繼續使用。

## CI

[Verify 工作流程](../.github/workflows/verify.yml) 執行 npm 乾淨安裝、Chromium 安裝及根目錄的完整驗證。HTTP 與瀏覽器測試各自使用獨立 PostgreSQL 容器。
