# Configuration Management Platform 開發規格與 Agent 執行計畫

規格版本 v1.0 · 2026-12-15 · 專案 `express-server` · 起點 `interview-ready@2472e46`

這份文件整合產品 SPEC、ROADMAP、各階段 SPEC 與 PLAN、驗收紀錄及交接規則。參考工作區的 `AI Template/README.md`、`PLAN.template.md` 及前後端 `AGENTS.md`。執行 Agent 只拿到本專案時，也可依本文件接手。

初版僅含規劃。執行 Agent 收到使用者指令後，負責在每階段驗收通過後建立本機 Git commit。各階段進度見第 4 節。**沒有通過驗收或沒有成功提交，均不得進入下一階段。**

## 1. 產品 SPEC

讓團隊依專案及環境管理設定。示範主線為 Editor 更新 Staging 的設定，另一位同事遇到版本衝突，Admin 查看差異並還原，Viewer 核對結果。Production 的同名設定保持不變。

| 需求 | 可觀察結果 | 負責階段 |
| --- | --- | --- |
| R01 可重現開發環境 | 從乾淨環境啟動、測試、建置，保留既有 CRUD 行為 | 00、01 |
| R02 可靠儲存 | 舊資料能匯入，服務重啟後仍可讀取，失敗交易不留下部分結果 | 02 |
| R03 存取控制 | 登入後只能在有權限的專案執行允許的操作 | 03、04 |
| R04 設定管理 | 跨環境隔離、型別驗證、批次匯入匯出、衝突提示 | 04 |
| R05 可追溯性 | 能比較版本、還原並核對誰在何時做了什麼 | 05 |
| R06 操作體驗 | 使用者可在管理介面完成上述流程，失敗時知道如何恢復 | 06 |
| R07 交付 | 可重建容器、執行 CI 檢查並依文件完成五分鐘展示 | 07、08 |

### 建議的產品規則與邊界

- 角色以專案為範圍。Viewer 可讀取設定與歷史，Editor 另可新增、修改、刪除、匯入及匯出，Admin 另可管理成員、專案與環境、查閱稽核及還原版本。初始管理員由 seed 建立。無成員資格不可讀寫該專案。
- 預設環境為 Development、Staging、Production。設定唯一鍵為專案、環境、key 的組合。MVP 管理一般設定，不作為密鑰保管庫。示範、日誌及證據不得包含真實憑證。
- 保留既有巢狀 JSON 路徑語意與字串、數字型別。新增布林與 JSON 值時使用明確型別欄位，避免把字串 "0" 當成數字。匯入匯出的格式、錯誤及相容性需同步寫入 API 契約。
- 建議版本採完整快照，方便展示差異與還原。版本及稽核與原設定在同一筆交易完成。版本衝突回傳 409，前端保留草稿並提供重新載入選項。
- 本版不要求公開部署、真實帳號資料或外部付費服務。上述產品細節是規劃預設，後續使用者修訂優先，變更時依第 6 節更新驗收範圍。

### 技術架構與相容性

起始基準以 npm 管理 Vue 2、Vite、Element UI 及 Express，前端在 `src/`，後端在 `server/`，資料在 `server/mockData/DB.json`。前端 `/api` 由 Vite 轉送到 Express 的 `/resources` 等路由。原有 `npm test` 包含 4 個 HTTP 整合測試、2 個前端邏輯測試。

目標為 npm workspaces 單一儲存庫。建議目錄為 `apps/web`（Vue 3、TypeScript、Pinia、Element Plus）、`apps/api`（Express、TypeScript、Prisma）、`packages/contracts`（OpenAPI、共用型別）。PostgreSQL 負責持久化。瀏覽器經開發代理或 Nginx 呼叫 API，後端依序處理驗證、權限、業務規則與儲存。由根目錄保留啟動與驗證入口。

遷移期間以測試鎖定行為。Phase 03 起登入要求屬預期變更，Phase 04 起明確指定專案與環境。更新前後端、測試、文件及舊路由處置方式，禁止保留可繞過授權的舊入口。新增的技術文件與工具由後續 Agent 在對應階段交付，本次規劃只維護此檔。

## 2. ROADMAP 與授權

| 階段 | 交付結果 | 分支名稱（前綴 feature/） | 前置條件 |
| --- | --- | --- | --- |
| 00 | 工程基準與可重跑驗證 | phase-00-foundation | 確認基準與執行授權 |
| 01 | Vue 3 與 TypeScript 遷移 | phase-01-vue3 | 00 已驗收並提交 |
| 02 | PostgreSQL 持久化 | phase-02-database | 01 已驗收並提交 |
| 03 | 身分與權限管理 | phase-03-auth | 02 已驗收並提交 |
| 04 | 多環境設定管理 | phase-04-configuration | 03 已驗收並提交 |
| 05 | 版本與稽核 | phase-05-versioning | 04 已驗收並提交 |
| 06 | 管理介面 | phase-06-admin-ui | 05 已驗收並提交 |
| 07 | 容器與 CI/CD | phase-07-devops | 06 已驗收並提交 |
| 08 | 面試交付與最終驗收 | phase-08-release | 07 已驗收並提交 |

- `PLAN_ONLY` 只規劃。
- `PHASE_LOOP NN` 執行指定階段，驗收後建立本機 commit，核對成功即停止交接。
- `FULL_LOOP NN..MM` 在授權範圍內逐階段執行，每階段都需獨立驗收和提交。通過後可自動繼續，無須逐項確認。未指明範圍時只執行使用者指定的階段。
- 本機階段提交是實作任務的一部分。未另行授權不得 push、merge、修改 main、發布、部署或操作正式資料。
- 進度取自各階段 PLAN 的 I（功能）及 V（驗證）勾選數，分開統計。即使兩者均達 100%，仍須查核 Git 提交才能判定 DONE。

## 3. Agent Loop

### 接手與分支

1. 讀取本文件、適用的 AGENTS.md、既有測試與契約。確認使用者授權範圍，執行 `git status -sb`、`git branch --show-current`、`git log -1 --oneline`，辨識既有變更。保留使用者工作，不執行破壞性重設。
2. 首階段從 `interview-ready` 建立 `feature/phase-00-foundation`。如本規劃檔尚未追蹤，保留並納入 00 的提交。後續分支直接從上一階段已驗收的 commit 建立，確保完整繼承，不需預先 merge。若分支已存在，先檢查歷史與工作區再續作，不覆蓋或重建。
3. 從 01 起，以 `git show <前階段SHA>` 檢查提交內容及該版計畫的驗收紀錄，以 `git merge-base --is-ancestor <前階段SHA> HEAD` 核對祖先關係。記下完整前置 SHA。若前一階段只勾選未提交，先完成它的提交與核對。
4. 同階段如有多位 Agent，先分配不重疊的任務 ID。各自記錄本端證據，指定一位整合 Agent 負責跨端驗收、檢視差異與階段提交。不得以分工提交取代整體驗收。

### 實作、驗證與修復

1. 依階段內編號與依賴選取一個未完成任務，先讀對應 SPEC。完成可從正常入口觀察的功能後勾選 I。只做前端畫面或只用 mock 無法完成跨端驗收。
2. 執行同號 V 與受影響的回歸檢查。逐項把工作目錄、命令或操作、輸入、預期、實際結果、證據位置填入該階段，再勾選通過項。缺少環境或未實際執行時保持未勾選。
3. 失敗先找原因，修復後重跑失敗項與回歸。建議同一任務連續三次修復後驗證仍失敗即標記 BLOCKED，跨會話累計。記錄原因、每次嘗試、最小恢復條件，繼續本階段其他不受阻任務。不得刪除斷言、跳過失敗測試或降低驗收標準來過關。
4. 每階段同步更新 `INTERVIEW.md`，記錄本階段問題、選型、替代方案、取捨、面試追問和對應程式碼或測試。重要決策寫入 `docs/decisions/`。若沒有新決策，引用既有紀錄即可。

### 階段提交規則

- 所有 I、V 及階段結案項目須完成。先執行完整驗證與整合案例，審閱 `git diff` 和新增檔案，再將證據與狀態寫回此檔。任何未通過項、未解阻礙或缺失證據都不得建立階段完成提交。
- 使用 `git add -- <本階段檔案>` 精準暫存。檢查 `git diff --cached --check`、`git diff --cached --stat` 和 `git diff --cached`，排除無關變更、憑證與產物。依各階段建議訊息執行 `git commit -m "<訊息>"`，提交內容需含實作、測試、文件及本階段驗收證據。
- 提交後執行 `git rev-parse HEAD`、`git show --stat -1` 和 `git status -sb`，確認產生新 SHA、內容完整、該階段沒有遺漏的未提交檔案。回報分支、完整 SHA、驗收摘要和下一步。提交失敗停在當前階段，修復後重試，不跳過 Git hooks。
- 本檔在提交前記錄「驗收通過，待提交」。**DONE 以含該紀錄的實際 Git commit 為準**。當次 SHA 寫在交接回報及下一階段的前置欄，避免為寫入自身 SHA 再次改動提交。末階段以最終交接回報及 Git 歷史核對。

## 4. 分階段 SPEC 與 PLAN

每組同號 I、V 對應一個需求，例 `P02-I03` 對應 `P02-V03`。依序實作，有獨立任務時可在本階段內調整順序。下列命令如尚未存在，須由負責階段先建立並驗證。

### Phase 00　工程基礎與驗證入口

**SPEC**　R01。開發者從全新工作區安裝依賴，能以根目錄指令啟動、測試與建置原有系統。

**PLAN**　前置基準 `2472e46ca2c969b58254db185597c18e4332ed4e`，使用者已授權 Phase 00。狀態驗收通過，待提交。

- [x] P00-I01　盤點現有啟動、API、檔案資料與測試，記錄遷移前基準。
- [x] P00-V01　根目錄 npm ci、npm test、npm run build，核對既有 6 項測試與建置結果，記錄既有警告及環境版本。
- [x] P00-I02　建立 npm workspaces，移動前後端並保留根目錄 scripts、Vite 代理、下載範例與資料路徑。
- [x] P00-V02　乾淨安裝後執行 npm run server、npm run dev。首頁可讀入原資料，下載的 XLSX 可開啟；確認舊資料檔未被測試修改。
- [x] P00-I03　建立根目錄與分端 AGENTS.md、環境變數範例和測試隔離規則。依本案調整前後端指引。
- [x] P00-V03　從各應用目錄確認能定位本計畫與共用契約。使用獨立測試資料完成重設，核對真實設定及憑證未進版控。
- [x] P00-I04　建立 ESLint、Prettier、型別檢查、單元、HTTP、Playwright、建置與 npm run verify。檢查指令不得自動改寫原始碼。
- [x] P00-V04　執行 verify，確認各步驟確實執行。瀏覽器新增、搜尋、編輯、重整、刪除同一筆資料，重新載入後確認消失。Stop hook 僅在另有可運作的 verify:stop 時啟用。

**結案 Checklist**

- [x] P00-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P00-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-00-foundation`。環境為 Windows、Node.js 22.14.0、npm 10.9.2。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P00-V01 | 根目錄，起始基準 | `npm ci --no-audit --no-fund`、`npm test`、`npm run build` | 原有測試與建置通過 | 403 個套件安裝成功，4 個 HTTP 與 2 個前端測試通過，Vite 建置 357 個模組。既有警告包括 Vue 2 停止維護、相依套件淘汰、Browserslist 資料過期、legacy core-js polyfill 和 chunk 大小。 | 通過 |
| P00-V02 | 根目錄，Chromium | `npm ci --offline --no-audit --no-fund`、`npm run server`、`npm run dev -- --host 127.0.0.1 --strictPort`，開啟首頁並下載範例 | 預設資料與 XLSX 可讀 | 安裝 427 個套件。3030 與 8666 啟動成功，首頁 HTTP 200，畫面載入且代理回應的 13 筆資料全數符合原檔。下載內容與原 XLSX 雜湊相同，工作簿及工作表 XML 可解析。DB.json 搬移前後的 SHA-256 均為 `19B44E2560A76A4DD118E6699395E0DD9BCFCACC25F5879CC508A2275B1E8318`。 | 通過 |
| P00-V03 | `apps/web`、`apps/api`、根目錄 | 從兩個應用目錄查找計畫與共用契約，執行隔離測試並檢查 Git 排除規則 | 文件可定位、測試資料可重設，私人配置和產物受到排除 | 兩個目錄均可定位根計畫與共用契約。HTTP 測試建立及清除暫存檔，瀏覽器測試每次重建種子資料並確認回到初始狀態。Git 排除本機環境檔及測試產物，保留 `.env.example`。 | 通過 |
| P00-V04、整合及回歸 | 根目錄，Chromium | `npm run verify`，新增數值 0、搜尋、更新為 42、重整、刪除、重整 | 各驗證步驟完成，重整如實顯示寫入及刪除結果 | ESLint、Prettier、前後端型別檢查、4 個 HTTP 測試、2 個前端測試、1 個 Playwright 測試及建置通過。參見 `tests/editor.spec.cjs`。建置仍回報基準的 Browserslist、legacy polyfill 及 chunk 大小訊息。 | 通過 |

| 任務 ID | 失敗原因及次數 | 修復方式 | 重跑結果 | 阻礙、恢復條件及下一步 |
| --- | --- | --- | --- | --- |
| P00-V01 | 沙箱攔截 esbuild 讀取父目錄，初次前端測試及建置失敗 | 以授權的執行環境重跑同一命令 | 測試與建置通過 | 已解除 |
| P00-V02、P00-V04 | 初次 npm 包裝指令未轉送參數，Vite 端口與 Vitest 執行模式偏離預期。一次啟動驗證遇到服務尚未就緒。初次建置後檢查把 dist 納入格式範圍 | 加上 npm 參數分隔，驗證等待服務就緒，靜態檢查排除建置產物 | 首頁、下載及完整回歸通過 | 已解除 |

交接從 Phase 01 的 `P01-I01` 開始。收到 Phase 01 執行授權後，先以本階段實際提交作為前置 SHA。

**驗收通過後必須提交**　`git commit -m "chore(phase-00): establish workspaces and regression checks"`。依第 3 節核對提交，成功後才可進入 Phase 01。

### Phase 01　Vue 3 與 TypeScript

**SPEC**　R01。維持原列表、新增與編輯入口，遷移畫面和狀態管理，使用者不需改變既有 CRUD 流程。

**PLAN**　前置 Phase 00 `4daf35f0fa1f4a4d9f0188cb4d68549e51c7e1ce` 已驗收並提交。狀態驗收通過，待提交。

- [x] P01-I01　將 Vue 2、Vue Router 3、Element UI 遷移到 Vue 3、Router 4、Element Plus，採用 Composition API 與 TypeScript。
- [x] P01-V01　型別檢查與 production build 通過。首頁、建立頁、編輯頁可直接進入及重新整理，缺少 key 時顯示可恢復提示。
- [x] P01-I02　導入 Pinia、共用 API Client、型別、Composables 與表單元件。
- [x] P01-V02　元件測試覆蓋字串、數字 0、篩選與刪除後重抓清單。編輯數字後 GET 仍為數字。
- [x] P01-I03　補上 Loading、Error、Empty、重試及重複送出防護。
- [x] P01-V03　模擬延遲、空集合、409 及服務中斷，確認狀態切換與草稿保留。以真實 API 重跑 Phase 00 CRUD E2E。

**結案 Checklist**

- [x] P01-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P01-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-01-vue3`，Windows、Node.js 22.14.0、npm 10.9.2。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P01-V01 | 根目錄，Chromium | `npm run typecheck`、`npm run build`、深層路由重整與直接造訪 `/edit` | 路由可以重整並從缺少 key 的狀態恢復 | 型別檢查與建置通過，Playwright 核對首頁、建立、編輯和返回資源列表的連結。 | 通過 |
| P01-V02 | 根目錄，Vitest 和 Chromium | 以字串與數字 0 篩選，刪除後重新載入，將 0 更新為 42 後呼叫 GET | 值與型別保留 | `HomeView.spec.ts` 驗證表格更新，`editor.spec.cjs` 驗證回傳值為 JSON 數字。 | 通過 |
| P01-V03、整合及回歸 | 根目錄，Chromium | `npm run verify`，延遲、空集合、模擬中斷及真實重複鍵 409 | 能查看狀態、重試及保留草稿 | 4 個 HTTP、1 個前端元件測試、2 個 Playwright 測試和建置通過。完整 CRUD 搭配真實 Express。 | 通過 |

首次 E2E 的 Vite 套件由工作區解析後可啟動。重整測試等待非同步路由完成後重跑通過。下一階段使用本階段實際提交作為前置 SHA。

**驗收通過後必須提交**　`git commit -m "feat(phase-01): migrate the editor to Vue 3 and TypeScript"`。依第 3 節核對提交，成功後才可進入 Phase 02。

### Phase 02　PostgreSQL 與 Prisma

**SPEC**　R02。把檔案儲存換成可持久化的資料庫。以舊 JSON 進行一次可核對、可重跑的遷移。

**PLAN**　前置 Phase 01 `737f6027053e1ce2b1f58f018ae6cc30e66bbb5f` 已驗收並提交。狀態驗收通過，待提交。

- [x] P02-I01　後端遷移 TypeScript，拆分 Controller、Service、Repository。建立輸入驗證、共用錯誤格式和 OpenAPI 契約。
- [x] P02-V01　以 HTTP 測試確認原本 CRUD 成功狀態、錯誤 400、404、409、500 與前端行為。正式錯誤回應不得含堆疊。
- [x] P02-I02　建立 PostgreSQL 測試環境、Prisma Schema、索引、Migration、Seed 與預設專案及環境。
- [x] P02-V02　由空白測試庫套用 migration、seed，再執行一次確認不重複。重啟 API 後資料可讀，資料庫測試不得連正式庫。
- [x] P02-I03　提供舊 JSON 匯入與比對工具，保留原檔、陣列順序和型別，說明失敗復原方式。
- [x] P02-V03　將 DB.json 副本匯入，逐鍵比對展開結果與型別。重跑不重複，損壞檔案不寫入，原檔校驗值不變。
- [x] P02-I04　使用交易與唯一約束處理寫入，將檔案儲存專用測試替換為對等資料庫保證。
- [x] P02-V04　注入中途失敗確認完整回滾。並行新增不同鍵皆保留，相同鍵只成功一次，真實前端 CRUD 通過。

**結案 Checklist**

- [x] P02-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P02-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-02-database`，Windows、Node.js 22.14.0、PostgreSQL 16。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P02-V01 | 專案根目錄及隔離測試庫 | `npm run test:http` 和 Chromium CRUD | HTTP 狀態相容、500 無堆疊 | CRUD 200/201/204 與 400/404/409/500 檢查通過。500 回傳一般化錯誤。 | 通過 |
| P02-V02 | 隔離 PostgreSQL 容器 | 空庫執行 migration deploy 兩次，seed 兩次，關閉並重啟 API | 無重複資料，重啟後可讀 | 第二次無待套用 migration。預設專案 1 筆、環境 3 筆。重啟後保留數字與陣列索引。 | 通過 |
| P02-V03 | 隔離庫，暫存 DB.json 副本 | 匯入損壞 JSON、匯入副本兩次、比對型別與 SHA-256 | 損壞檔無寫入，重跑冪等 | 13 筆鍵值與型別相符，原檔與副本雜湊一致，重跑略過。見 `apps/api/api.check.cjs`。 | 通過 |
| P02-V04 | 隔離庫及 Chromium | 注入資料庫 CHECK 拒絕刪除，並行送出 13 筆含 1 筆重複的新增，執行 `npm run verify` | 原子回滾與一致並行結果 | 注入失敗後原資料完整，移除測試約束後可刪除。新增 12 筆成功、1 筆 409。整體 5 個 HTTP、1 個元件、2 個 E2E 與雙端建置通過。 | 通過 |

初次重啟測試修正 JSONB 物件順序的斷言；測試約束改為只強制後續寫入，避免套用到其他測試既有資料。重跑全數通過。

**驗收通過後必須提交**　`git commit -m "feat(phase-02): persist configuration with Prisma and PostgreSQL"`。依第 3 節核對提交，成功後才可進入 Phase 03。

### Phase 03　登入與 RBAC

**SPEC**　R03。管理員能維護成員，使用者依有效身分和專案角色操作。先在預設專案驗收，下一階段再驗跨專案。

**PLAN**　前置 Phase 02 `26a44bd64f42c1782d140e9c7fb0a55be87982b1` 已驗收並提交。狀態驗收通過，待提交。

- [x] P03-I01　實作密碼雜湊、登入、登出、短期 Access Token、Refresh Token 輪替與撤銷。
- [x] P03-V01　正確帳密可登入，錯誤帳密失敗。過期後可刷新，舊 Refresh Token 不能重用，登出後不能再刷新。資料庫不含明文密碼。
- [x] P03-I02　建立專案成員、角色管理與後端授權中介層，預設拒絕未授予操作。
- [x] P03-V02　依第 1 節角色表逐一呼叫真實 API。未登入為 401，Viewer 寫入及 Editor 管理成員為 403，Admin 可調整角色，調整後權限生效。
- [x] P03-I03　建立登入頁、成員管理、路由守衛、權限操作顯示及工作階段失效提示。
- [x] P03-V03　三個角色各自登入瀏覽器，檢查可見操作、直接進入受限頁面、登入逾時與登出狀態。以已登入身分重跑 CRUD。

**結案 Checklist**

- [x] P03-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P03-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-03-auth`，Windows、Node.js 22.14.0、PostgreSQL 16、Chromium。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P03-V01 | 根目錄及隔離測試庫 | `npm run test:http`，登入、過期、refresh、登出、重用舊 cookie | 只接受有效憑證，撤銷後不可刷新 | 無效密碼 401，雜湊與密碼不同。過期 access 401，舊或撤銷 refresh 401，新 access 200。 | 通過 |
| P03-V02 | 隔離庫，真實 HTTP | 使用 Viewer、Editor、Admin 操作設定及成員 | 逐角色執行後端授權 | 匿名 401，Viewer 可讀且寫入與下載 403，Editor 管理 403。Admin 可管理，升級後原工作階段立即套用新角色。 | 通過 |
| P03-V03、整合及回歸 | 根目錄，Chromium | `npm run verify`，三角色登入、直接造訪受限路由、逾期、登出、已登入 CRUD | 前端入口守衛與後端權限一致 | 6 個 HTTP、1 個元件、3 個 E2E 與建置均通過。 | 通過 |

**驗收通過後必須提交**　`git commit -m "feat(phase-03): enforce authentication and project roles"`。依第 3 節核對提交，成功後才可進入 Phase 04。

### Phase 04　專案、環境與設定管理

**SPEC**　R03、R04。管理者能切換專案及環境，編輯有型別的設定，批次寫入出錯或資料過期時不覆蓋原值。

**PLAN**　前置 Phase 03 `86b8e90359985d32388de5c3f7fdbc9244d27167` 已驗收並提交。狀態驗收通過，待提交。

- [x] P04-I01　實作專案與環境管理介面、成員範圍及環境選擇器，所有路由明確指定資料範圍。
- [x] P04-V01　建立 A、B 專案與三種環境。在 A 的 Staging 改同名鍵，核對 Production 和 B 不變。非成員請求不得取得資料。
- [x] P04-I02　提供 String、Number、Boolean、JSON 設定 CRUD、後端搜尋、穩定排序及分頁。
- [x] P04-V02　往返測試空字串、0、false、巢狀 JSON、非法型別和重複 key。固定資料跨頁不漏列，切換環境不顯示舊結果。
- [x] P04-I03　定義 JSON 匯入匯出格式、批次修改及交易邊界。匯入前提示衝突及錯誤列。
- [x] P04-V03　匯出後匯入空環境，逐項比對值與型別。批次中一筆無效時整批未變更，Viewer 不可匯入或匯出。
- [x] P04-I04　建立版本欄位與條件更新，衝突時保留草稿並允許重新讀取。
- [x] P04-V04　兩個瀏覽器讀同一版本。第一人成功修改，第二人送出舊版本得到 409，畫面保留草稿，資料庫仍為第一人的結果。

**結案 Checklist**

- [x] P04-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P04-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-04-configuration`，Windows、Node.js 22.14.0、PostgreSQL 16、Chromium。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P04-V01 | 根目錄、隔離資料庫和 Chromium | HTTP 建立專案、環境，寫入 Staging；切換 Production | 非成員拒絕，跨環境與專案資料獨立 | 測試確認同 key 的 Production 及第二專案未變，非成員 403，舊全域路由 404。 | 通過 |
| P04-V02 | 隔離資料庫 | 送出空字串、0、false、巢狀 JSON 和不符型別；以 size=2 讀取兩頁 | 往返型別一致且無漏列 | 重啟後 4 筆正確，非法型別 400，重複 409，兩頁共 4 個唯一鍵。 | 通過 |
| P04-V03 | 隔離資料庫 | 匯出後匯入 Production；批次送入有效列與未指定版本的衝突列 | 原子寫入，角色受限 | 匯出內容一致，失敗批次維持原資料，錯誤回應指出列號。Viewer 匯入／匯出 403。 | 通過 |
| P04-V04 | Chromium 兩個獨立瀏覽器環境 | 同時讀版本 1，先送第一份，再送第二份草稿 | 第一份保留，第二份 409 且保留輸入 | 重讀目前版本能看見第一份的值，第二份草稿仍留在輸入欄。 | 通過 |
| 整合與回歸 | 根目錄 | `npm run verify` | 整合驗收與建置通過 | 6 個 HTTP、1 個元件、4 個 E2E 與雙端建置。 | 通過 |

驗證修正範圍選擇器的無障礙名稱，並在頁面導航前讀取相應的 HTTP 回應。

**驗收通過後必須提交**　`git commit -m "feat(phase-04): manage typed settings across isolated environments"`。依第 3 節核對提交，成功後才可進入 Phase 05。

### Phase 05　版本、還原與稽核

**SPEC**　R05。Admin 可比較歷史版本並還原。任何成功異動均可追溯，歷史不可由一般編輯流程改寫。

**PLAN**　前置 Phase 04 `b18579d429f411951b0cef4862dd488821e1d38b` 已驗收並提交。狀態驗收通過，待提交。

- [x] P05-I01　建立不可覆寫的版本快照，涵蓋新增、修改、刪除、批次異動，既有資料建立初始版本。
- [x] P05-V01　同值重送不產生額外版本。實際修改版本遞增，刪除後仍查得到歷史，批次異動逐筆可追蹤。
- [x] P05-I02　提供版本清單與差異畫面，含前後值、操作者、時間。
- [x] P05-V02　比較新增、刪除、型別改變、巢狀 JSON 變更，畫面標示與儲存快照一致。
- [x] P05-I03　完成 Admin 還原 API、差異預覽、確認視窗和還原後更新，沿用衝突檢查。
- [x] P05-V03　V1 為 Hello、V3 為 World。Admin 還原 V1 後產生 V4 Hello，V1 至 V3 保留且新增稽核。Editor、Viewer 操作為 403，過期版本為 409。
- [x] P05-I04　同筆交易保存設定、版本、稽核。提供時間、操作者及動作篩選，限制敏感欄位。
- [x] P05-V04　模擬稽核寫入失敗，三者均不改變。Admin 搜尋可找到還原事件，非 Admin 不可讀，檢查日誌與匯出無憑證。

**結案 Checklist**

- [x] P05-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P05-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-05-versioning`，Windows、Node.js 22.14.0、PostgreSQL 16、Chromium。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P05-V01 | 根目錄及隔離測試庫 | 同值重送、更新、刪除與兩筆批次匯入 | 同值版號維持，其他異動可追蹤 | 同值仍為 V1，刪除快照保留，匯入逐筆紀錄 Import。 | 通過 |
| P05-V02 | HTTP 與 Chromium | 建立字串、改成含 false 與 0 的巢狀 JSON、改回字串、比較 | 畫面與快照含值、型別及時間 | HTTP 快照對應三版值與操作者，瀏覽器顯示 JSON 到字串的變化。 | 通過 |
| P05-V03 | Chromium 與隔離資料庫 | V1 Hello、V3 World，Admin 預覽並還原 V1 | V4 為 Hello，舊快照保留；409 與 403 適用 | 瀏覽器完成還原，HTTP 驗證舊快照、Editor／Viewer 403、過期請求 409。 | 通過 |
| P05-V04、整合及回歸 | 根目錄，隔離資料庫及 Chromium | 注入 AuditEvent 寫入失敗，以動作、時間及操作者篩選 | 設定、版本、稽核一起回滾；保留最小資訊 | 500 後值與版本維持 V4、快照和稽核數不變。稽核回應含必要欄位，未包含設定值或憑證。7 個 HTTP、1 個元件、5 個 E2E 與建置通過。 | 通過 |

瀏覽器測試改用完整鍵名比對設定欄，避免把同列的歷史操作連結誤認為鍵名。

**驗收通過後必須提交**　`git commit -m "feat(phase-05): record revisions and support audited rollback"`。依第 3 節核對提交，成功後才可進入 Phase 06。

### Phase 06　管理介面與操作體驗

**SPEC**　R06。將已可運作的各階段功能整合為一致的管理後台，讓使用者辨識目前專案、環境與操作風險。

**PLAN**　前置 Phase 05 `889806009f568d9db1fbe7162b618dfd66f2c978` 已驗收並提交。狀態驗收通過，待提交。

- [x] P06-I01　建立 Design System、深淺色主題、Sidebar、Breadcrumb、Dashboard 及環境標示。
- [x] P06-V01　不同角色登入，檢查統計與 API 一致、導覽與角色相符、重整保留主題，Production 可清楚辨識。
- [x] P06-I02　整合設定表格、JSON Editor、欄位驗證、版本 Diff Viewer 與 Audit Timeline。
- [x] P06-V02　由列表完成搜尋、編輯、衝突處理、比較、還原與稽核查詢。非法 JSON 阻擋送出並顯示錯誤。
- [x] P06-I03　支援響應式版面、鍵盤操作、焦點恢復、錯誤重試與空狀態。
- [x] P06-V03　以 390、768、1440 px 視窗檢查主要畫面及兩種主題，保存視覺比對證據。以鍵盤完成對話框操作，確認無非預期 console error。

**結案 Checklist**

- [x] P06-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P06-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-06-admin-ui`，Windows、Node.js 22.14.0、PostgreSQL 16、Chromium。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P06-V01 | Chromium 與隔離資料庫 | 依序登入 Viewer、Editor、Admin，檢查 Dashboard、主題與 Production | 導覽按角色顯示，統計與資料一致 | Dashboard 總數符合資料庫，Admin 專屬導覽正確，重整保留深色主題，Production 使用獨立文字與顏色。 | 通過 |
| P06-V02 | 根目錄及 Chromium | 列表搜尋、編輯、版本衝突、比較還原及稽核；編輯表單輸入無效 JSON | 端對端可操作，非法 JSON 阻擋寫入 | 四條獨立瀏覽器測試涵蓋上述操作，表單顯示解析錯誤並停留編輯頁。 | 通過 |
| P06-V03、整合及回歸 | 根目錄，Chromium | `npm run verify`，三種視窗寬度及兩種主題，逐鍵操作刪除對話框 | 響應式畫面，Escape 關閉並恢復焦點 | 桌機、平板、手機均在測試內截圖。對話框鍵盤流程、焦點與頁面錯誤檢查通過，總計 7 個 HTTP、1 個元件、6 個 E2E 及雙端建置。 | 通過 |

截圖由 `tests/editor.spec.cjs` 寫入該測試的 `test-results` 子目錄，檔名含主題與視窗寬度。查看截圖後調整窄螢幕的設定表格與導覽列高度。

**驗收通過後必須提交**　`git commit -m "feat(phase-06): integrate the administration dashboard"`。依第 3 節核對提交，成功後才可進入 Phase 07。

### Phase 07　Docker 與 CI/CD

**SPEC**　R07。新環境能以容器啟動服務，程式變更能自動驗證，部署及回復步驟可在本機演練。

**PLAN**　前置 Phase 06 `605022f34d2d808a29c36eea92d562a8272283a2` 已驗收並提交。狀態驗收通過，待提交。

- [x] P07-I01　建立前後端 Dockerfile、Compose、PostgreSQL volume、健康檢查、初始化及 Nginx 代理。
- [x] P07-V01　在隔離的 Compose 專案執行 docker compose up --build -d，確認服務健康、深層路由重整及 API 正常。寫入後重啟容器，資料仍在。
- [x] P07-I02　建立 GitHub Actions 工作流程，涵蓋乾淨安裝、測試庫、型別、格式、測試、建置及 E2E。
- [x] P07-V02　檢查 workflow 語法，於本機重跑相同工作步驟。用隔離樣本驗證失敗會傳回非零狀態。遠端實跑須另有授權，未執行不得宣稱遠端 CI 通過。
- [x] P07-I03　建立可識別版本的產物、環境變數注入、部署與回復程序，將外部發布設為另行授權。
- [x] P07-V03　本機以 production build 啟動，完成登入、修改、還原，演練回到前一可用映像。確認前端產物、映像設定及日誌不含測試密鑰。

**結案 Checklist**

- [x] P07-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P07-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-07-devops`，Windows、Docker Engine 29.6.2、Compose 5.3.1。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P07-V01 | 根目錄，Compose 專案 `config-rehearsal-7e1e6b2c` | `npm run verify:compose` 執行 `docker compose up --build -d --wait`，Chromium 重開深層路由，重啟容器 | 三項服務健康、初始化完成、重啟後仍可讀取 | db、api、web 通過健康檢查，init 成功，`/edit?key=compose.rehearsal` 回傳 200，重啟後還原的 V3 仍在。 | 通過 |
| P07-V02 | actionlint 容器及乾淨的 Windows 工作區 | actionlint 1.7.7、`npm ci`、Chromium 安裝及 `npm run verify`；將非法 JavaScript 傳給 ESLint stdin | 工作流程語法、等效步驟及故障退出碼可核對 | actionlint 通過，完整的本機 CI 步驟通過，隔離的非法樣本退出碼為 1。尚無遠端 CI 執行紀錄。 | 通過 |
| P07-V03 | 本機 Compose 正式建置環境 | 登入、修改與還原，切回 `7e1e6b2c-previous` | 先前映像可用且資料保留，產物無注入的測試密碼 | `/version.txt` 顯示回復的標籤，還原值與版本一致。映像設定、靜態前端和日誌均未發現演練密碼。兩個映像標籤使用相同程式內容，以本機驗證版本切換。 | 通過 |

**驗收通過後必須提交**　`git commit -m "ci(phase-07): containerize services and automate verification"`。依第 3 節核對提交，成功後才可進入 Phase 08。

### Phase 08　最終驗收與面試交付

**SPEC**　R01–R07。第三人只依 README 即可啟動並操作示範。能以程式、測試與量測回答架構取捨。

**PLAN**　前置 Phase 07 `58ff5a9ede529f2078c26f80f0d32c5d9d541f2b` 已驗收並提交。狀態驗收通過，待提交。

- [x] P08-I01　整理 README、架構圖、ER 圖、OpenAPI、ADR、角色說明及故障排查。
- [x] P08-V01　用全新工作區依 README 逐步執行，逐一比對 API 路徑、Schema、流程圖與實際程式，修正任何遺漏。
- [x] P08-I02　建立可重設的本機示範帳號、資料與五分鐘展示腳本，彙整 INTERVIEW.md。
- [x] P08-V02　實際計時演練登入、Staging 修改、版本衝突、Admin 還原、稽核及 Production 未變。重設後可重跑，所有示範資料均為虛構。
- [x] P08-I03　提供隔離本機效能測試與報告，標明環境、資料量、負載、延遲分位數、吞吐量及錯誤率。
- [x] P08-V03　使用相同條件至少重跑兩次，保存原始輸出、命令與差異說明。不得虛構效能改善或將本機數據當成正式環境保證。
- [x] P08-I04　逐項對照 R01–R07、各階段 commit、測試結果及未交付範圍，完成最終交接。
- [x] P08-V04　完整執行 npm run verify 與容器跨端流程，檢查每項需求有可追溯的通過證據。列出尚未授權的外部操作，核對最後一筆階段提交後結案。

**結案 Checklist**

- [x] P08-C1　上述功能與驗證全數完成，真實入口整合及完整回歸通過，證據已填。
- [x] P08-C2　審閱差異、範圍與相容性，更新面試筆記及交接欄，無未解阻礙。

**執行紀錄**　分支 `feature/phase-08-release`，Windows、Node.js 22.14.0、Docker Engine 29.6.2、Compose 5.3.1、PostgreSQL 16、Chromium。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| P08-V01 | 暫存乾淨 checkout、隔離資料庫 | `npm ci`、Chromium 安裝、README 的 migration、seed、import 與 compare、`npm run contract:check` | 文件可以重現，契約與路由一致 | 乾淨安裝正常，文件的資料指令核對 13 筆來源。OpenAPI 的 23 個操作符合 Express，路徑參數與所有本地引用解析成功。另從已含資料的舊 schema 實測遷移，確認陣列順序、數字 0 與字串 "0" 並建立初始版本。 | 通過 |
| P08-V02 | 乾淨 checkout 的 Compose、Chromium | `npm run verify:compose -- --release`，兩次重設並執行三角色劇本 | 409、還原、稽核、Production 獨立可重現 | 兩次自動演練為 2.463 與 2.533 秒，逐步結果見 `docs/evidence/interview-runs.json`，人工五分鐘腳本見 `docs/INTERVIEW-DEMO.md`。 | 通過 |
| P08-V03 | 同一個隔離 Compose 環境 | 100 筆設定、每輪 200 請求、8 併發、每頁 25 筆 | 同條件跑兩次並保存逐筆輸出 | p95 分別為 10.137、9.880 ms，兩輪均 0 / 200 錯誤。原始資料、其他分位數和吞吐量見 `docs/evidence/README.md`。 | 通過 |
| P08-V04、整合及回歸 | 乾淨 checkout 與隔離 Compose | `npm run verify` 及完整容器驗收，核對 R01–R07 | 回歸、正式前端與容器演練全部通過 | 7 個 HTTP、1 個元件、6 個 Playwright、雙端建置及契約檢查通過。正式建置登入、寫入、還原、深層路由、重啟和標籤回復已演練。需求對照見 `docs/DELIVERY.md`。 | 通過 |

結案範圍為本機提交、測試、容器與文件。遠端推送、合併、部署、發布及正式資料操作仍需另行授權。

**驗收通過後必須提交**　`git commit -m "docs(phase-08): deliver the verified interview demo and runbook"`。依第 3 節核對提交，回報最終 SHA 後結案。

## 5. 證據與交接格式

在對應階段的「執行紀錄」下複製並填寫下表，每一個 V 項保留一列，另記整合與回歸。操作證據可引用測試名稱、可重現輸出摘要或去識別化截圖位置，避免只留「已通過」。尚未執行的欄位保持待填。

| 任務 ID | 工作目錄及環境 | 指令或操作與輸入 | 預期 | 實際結果與證據 | 判定 |
| --- | --- | --- | --- | --- | --- |
| Pxx-Vxx | 待填 | 待填 | 待填 | 待填 | 未執行 |

| 任務 ID | 失敗原因及次數 | 修復方式 | 重跑結果 | 阻礙、恢復條件及下一步 |
| --- | --- | --- | --- | --- |
| Pxx-Vxx | 待填 | 待填 | 待填 | 待填 |

狀態依序為 TODO、IN_PROGRESS、IMPLEMENTED、VERIFYING、驗收通過待提交、DONE。修復中標為 REPAIRING，無法推進標為 BLOCKED。工作中斷時留下當前分支、基準 SHA、最後驗證、未完成任務 ID、修復次數與可執行的下一步。接手者先比對 Git 及證據再續作。

提交後的交接回報應包含階段、分支、完整 commit SHA、功能與驗證完成數、實際執行的回歸結果、剩餘限制，以及下一階段或停止原因。若沒有新 SHA，明確回報「未提交，禁止進入下一階段」。

## 6. 規格修訂與續作

- 規格變動時記錄版本、日期、原因及影響的任務 ID。重新開啟相關 I、V 和結案勾選，保留無關證據；已完成階段以補充提交記錄修正，不改寫歷史。
- 舊測試與新規格衝突時記錄契約差異及替代驗收，保留原有保證中仍適用的部分。若前置驗收失效，先補驗與提交，再繼續下游階段。
- v1.0 為首次規劃，初始續作位置為 P00-I01。實際驗收與交接狀態見各階段執行紀錄。

## 7. 給下一位 Agent 的指令範例

單階段執行時可使用以下指令。

> 讀取 express-server/AGENT-LOOP.md，執行 PHASE_LOOP 00。先檢查基準並建立對應分支，依 SPEC 和 PLAN 實作、驗證、修復及回填證據。所有驗收通過後建立本機階段 commit，核對 SHA 並交接後停止。不 push、不 merge、不部署。

連續執行時可使用以下指令。

> 讀取 express-server/AGENT-LOOP.md，執行 FULL_LOOP 00..08。從第一個尚未驗收並提交的階段接手。每階段驗收通過後必須建立獨立本機 commit，確認新 SHA 和提交內容後才可建立下一階段分支。若驗收或提交失敗，留在原階段修復或回報阻礙。不 push、不 merge、不部署。
