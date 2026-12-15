# Config Manager

**Edit settings across environments, catch conflicting writes, and restore earlier versions.**

團隊共用的設定管理平台。兩人同時修改同一筆設定時，系統會保留後送出的草稿，讓編輯者先確認最新版本。

![Vue 3](https://img.shields.io/badge/Vue_3-176b51?logo=vuedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-235e9b?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-263449?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-336791?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-243349?logo=prisma&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-237541)
![Docker](https://img.shields.io/badge/Docker-1762ad?logo=docker&logoColor=white)

[Demo 展示](#demo) · [Architecture 架構](#architecture) · [Quick start 快速啟動](#start) · [Tests 驗證](#checks) · [五分鐘面試腳本](docs/INTERVIEW-DEMO.md)

![Atlas Commerce Staging dashboard with typed settings and recent activity｜設定分布和最近異動](docs/demo/dashboard.png)

<a id="demo"></a>
## Product tour · 功能展示

Two editors open the same checkout banner. The first saves a new delivery threshold. The second receives **HTTP 409**, reloads the current version, and keeps the unsaved draft.

左右兩個獨立瀏覽器工作階段都從 V1 開始。左側先調整免運門檻，右側的週末免運文案因版本過期而無法直接寫入。重新讀取 V2 後，可以同時看到伺服器的最新值與自己的草稿。

[![Two sessions editing checkout.banner｜雙視窗編輯與衝突處理](docs/demo/conflict.gif)](docs/demo/conflict.mp4)

**Watch or download MP4**　[Create, edit & delete · 新增與行內編輯](docs/demo/crud.mp4)　·　[Concurrent edits · 版本衝突](docs/demo/conflict.mp4)　·　[Restore & audit · 還原與追蹤](docs/demo/restore.mp4)

| Typed settings · 設定清單 | Version comparison · 版本比較 |
| --- | --- |
| [![Search and edit settings](docs/demo/settings.png)](docs/demo/settings.png) | [![Compare JSON snapshots](docs/demo/diff.png)](docs/demo/diff.png) |
| **Audit trail · 操作紀錄** | **Dark theme · 深色模式** |
| [![Restore event for store.navigation](docs/demo/audit.png)](docs/demo/audit.png) | [![Dashboard in dark mode](docs/demo/dark.png)](docs/demo/dark.png) |

The screenshots use a fictional **Atlas Commerce** project in Staging. An admin restores the original navigation from V1 after a V2 update. The restore creates V3, leaving both previous snapshots available for review.

展示資料來自隔離的電商測試專案。管理員把 `store.navigation` 從 V2 還原到 V1 的內容後，會產生 V3。可在稽核時間軸找到這次還原並回看差異。[手機版與改版前後對照](docs/evidence/phase-09/README.md)

<a id="architecture"></a>
## Architecture · 系統架構

```mermaid
flowchart LR
  UI["Vue 3 · Pinia · Element Plus"] --> Proxy["Vite / Nginx"]
  Proxy --> API["Express · TypeScript"]
  API --> Auth["Session + project role"]
  Auth --> Service["Type + version checks"]
  Service --> DB[("Prisma · PostgreSQL")]
  Import["Legacy JSON"] --> CLI["Import + compare"]
  CLI --> DB
```

| Design choice · 技術決策 | Behavior and trade-off · 行為與取捨 |
| --- | --- |
| [Project roles](apps/api/src/auth.ts) | Viewer reads, Editor writes, Admin restores and audits. 短效存取權杖搭配可輪替的 HttpOnly refresh cookie。伺服器依目前專案成員角色授權。 |
| [Concurrent writes](apps/api/src/settings.ts) | A stale version returns 409. 交易鎖住環境資料列後比對版本。這讓同一環境的批次寫入容易維持一致，也會讓不同 key 的寫入互相等待。 |
| [History and audit](apps/api/src/history.ts) | Settings, snapshots and audit events commit together. 完整快照方便比較與還原，儲存成本隨版本數增加。 |
| [API contract](packages/contracts/openapi.yaml) | The contract check compares Express routes and methods with OpenAPI. 另檢查路徑參數與文件內部引用，HTTP 測試負責驗證實際行為。 |

[Architecture & ER diagram](docs/ARCHITECTURE.md) · [API 與角色矩陣](packages/contracts/README.md) · [資料與版本設計決策](docs/decisions/0001-settings-and-revisions.md)

### Local read benchmark · 本機讀取量測

Phase 08 · PostgreSQL 16 · 100 settings · 25 rows per page · 8 concurrent clients · 200 GETs per run

| Run | p50 | p95 | p99 | Requests/s | Errors |
| --- | ---: | ---: | ---: | ---: | ---: |
| [1](docs/evidence/benchmark-1.json) | 6.868 ms | 10.137 ms | 18.716 ms | 1064.61 | 0/200 |
| [2](docs/evidence/benchmark-2.json) | 6.552 ms | 9.880 ms | 10.878 ms | 1165.43 | 0/200 |

These short loopback reads measure one machine only. 這是既有單機唯讀量測，無法推論正式流量或並行寫入能力。[環境與量測方法](docs/evidence/README.md)

<a id="start"></a>
## Quick start · 快速啟動

**Docker Compose** — Follow the [local deployment guide](docs/LOCAL-DEPLOY.md), then use the [three-role demo](docs/INTERVIEW-DEMO.md) at http://127.0.0.1:8080. 容器示範使用獨立的 Interview demo 專案。重設會替換該專案的環境與資料，只在專用本機資料庫操作。

**Development** — Use Node.js 22, Docker and PowerShell. Run these commands from the repository root with a fresh local database. Wait for PostgreSQL to be ready before migration. If you already have an API environment file, keep your settings and check the database URL first.

以下是本機開發流程。已設定 `apps/api/.env` 時請保留現有設定，先核對資料庫位置。若 PowerShell 阻擋 npm，可使用 `npm.cmd`。

```powershell
npm ci
docker run -d --name config-manager-local -p 127.0.0.1:5432:5432 -e POSTGRES_DB=config_manager -e POSTGRES_PASSWORD=local-config -v config-manager-data:/var/lib/postgresql/data postgres:16-alpine
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
docker exec config-manager-local pg_isready -h 127.0.0.1 -U postgres
# Continue after PostgreSQL reports 'accepting connections'.
npm run db:migrate
npm run db:tool -- seed
npm run db:tool -- import mockData/DB.json
npm run db:tool -- compare mockData/DB.json
```

資料庫啟動後再套用 migration。開兩個終端機分別執行 `npm run server` 和 `npm run dev`，開啟 http://localhost:8666 。Vite 會把 `/api` 請求轉給 3030 埠的 Express。

用 `apps/api/.env` 的 `INITIAL_ADMIN_EMAIL` 與 `INITIAL_ADMIN_PASSWORD` 登入。這組值供本機 seed 使用。Admin 可在 Members 新增本機帳號並指定 Viewer、Editor 或 Admin。使用 HTTPS 的環境可設定 `COOKIE_SECURE=true`。

Run `npm run server` and `npm run dev` in separate terminals. Open http://localhost:8666 and sign in with the initial admin credentials from `apps/api/.env`. Search for `menu.page`, then create a temporary key using **Create resource**.

```json
{"key":"messages.greeting","value":"Hello Taipei"}
```

搜尋 `greeting`，用 **Quick edit** 修改，再從 **History** 比較兩版。Admin 可用 **Restore earlier version** 還原，並在 **Audit** 篩選 Restore。最後刪除示範 key。舊 JSON 僅作為匯入來源，原檔保留。

<a id="checks"></a>
## Tests & media · 驗證與素材重建

Run `npm ci` and `npx playwright install chromium` before the first browser run. Docker must be running. The HTTP and browser suites start their own temporary PostgreSQL containers.

| Command | Purpose · 用途 |
| --- | --- |
| `npm test` | HTTP integration and Vue component tests · 後端整合與前端元件測試 |
| `npm run verify` | Lint, formatting, types, tests, browser flows, builds and OpenAPI · 完整回歸 |
| `npm run verify:compose -- --release` | Rehearse the three-role scenario and benchmark in isolated containers · 重跑容器演練並更新既有量測檔 |
| `npm run demo:capture` | Regenerate five PNGs, three MP4 clips and a GIF in `docs/demo/` · 重新產生本頁展示素材 |

**Capture prerequisites** — Install FFmpeg with libx264, palettegen and paletteuse. Put `ffmpeg` on PATH or set `FFMPEG_PATH` to its executable. The [Playwright scenario](tests/portfolio.cjs) creates an isolated Atlas Commerce fixture with 15 settings. It checks CRUD, a real 409, draft retention, and the V3 restore event before publishing the files.

只有重錄需要 FFmpeg。腳本透過測試專用 PostgreSQL 與本機 Vite 操作真實 API，登入後才開始錄影。執行成功會覆寫 `docs/demo/` 的同名素材，既有 Phase 09 對照圖及開發資料庫維持不變。

## Agent workflow · 開發與驗收

Each phase pairs implementation tasks with observable checks. The agent records results and reviews the diff before creating a local commit. The next phase starts from that verified commit.

[開發規格與階段紀錄](AGENT-LOOP.md) 將實作與驗證分開記錄。以衝突處理為例，驗收同時核對 HTTP 狀態、最新版本與尚未儲存的草稿。跨 Agent 交接時依 Git 歷史與驗收證據續作。

[Delivery checklist · 交付對照](docs/DELIVERY.md) · [Test evidence · 驗收證據](docs/evidence/README.md) · [Interview walkthrough · 面試演練](docs/INTERVIEW-DEMO.md)
