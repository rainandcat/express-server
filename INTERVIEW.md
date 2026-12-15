# 面試筆記

## Phase 00 · 工程基礎與驗證

**如何搬移目錄並確認功能相容？** 前後端各自成為 npm workspace，根目錄保留開發、建置和測試指令。先以舊目錄跑過四項 HTTP 整合測試與兩項前端測試，再用相同測試核對搬移結果。瀏覽器仍從 `/api` 存取 Express。可查看 [工作區指令](package.json)、[Vite 設定](apps/web/vite.config.js) 和 [設定 API 契約](packages/contracts/README.md)。

**為什麼選擇 npm workspaces？** 也可以讓兩端使用各自的安裝目錄與 lockfile。共用 lockfile 讓根目錄一次安裝即可啟動兩端，並集中驗證流程。代價是需確認每個 workspace 宣告自己的直接依賴，也要檢查根指令會將參數傳給內層指令。

**前端測試和瀏覽器測試各能找出什麼問題？** 前端單元測試鎖定數值 0 的篩選和刪除後更新清單。初版瀏覽器測試使用 Vite 代理、Express 與獨立 JSON，後來改用隔離的 PostgreSQL。驗證新增、搜尋、編輯、重整、刪除及 XLSX 下載。可查看 [前端測試](apps/web/src/components/__tests__/HomeView.spec.ts)、[HTTP 測試](apps/api/api.check.cjs) 和 [瀏覽器測試](tests/editor.spec.cjs)。

**如何確認型別與格式檢查可以在遷移前就開始？** 現有 JavaScript 和 Vue SFC 以 `checkJs` 在原框架上檢查，ESLint 和 Prettier 的驗證指令只讀取原始碼。Phase 01 可在同一驗證入口接上 Vue 3 與 TypeScript。

## Phase 01 · Vue 3 遷移

**哪些狀態適合放到 Pinia？** 清單資料和載入結果由 [Pinia store](apps/web/src/resource/store.ts) 管理。表單草稿與確認狀態留在各頁面，避免切頁時誤用另一筆草稿。以 [共用型別](packages/contracts/index.ts) 表達字串與數字，保留數字 0 的搜尋與更新語意。

**如何證明轉換保留既有操作？** 保留既有路由和 HTTP 形狀，以 [Playwright](tests/editor.spec.cjs) 執行首頁、新增、下載、搜尋、編輯、重整、刪除。用延遲回應、空回應、連線失敗和實際 409 驗證回復流程。
## Phase 02 · PostgreSQL 遷移

**為什麼先用 JSONB 搬移？** 現有 API 依巢狀結構驗證父節點並重編陣列索引。一環境一資料列能逐階段驗證，並以資料列鎖讓 API 程序共享寫入順序。可改成逐項正規化以改善查詢及並行寫入，代價是搬移時要額外保存容器與索引語意。

**如何跨重啟驗證？** 備份副本只讀，使用檔案雜湊做冪等識別。比較每筆展開的鍵和值與型別，HTTP 測試使用新的 API 行程連線實例，並以 PostgreSQL 約束驗證寫入失敗後原資料仍在。
## Phase 03 · 認證與授權

**為什麼使用可撤銷的 opaque token？** 資料庫只保存權杖雜湊，輪替採用比對舊雜湊的條件更新，登出可立即撤銷兩個權杖。Access Token 短效並保存在前端記憶體，Refresh Token 用同站 HttpOnly cookie 傳送。相較於無狀態 JWT，每次查詢資料庫可讓角色變更直接生效，也增加查詢成本。
## Phase 04 · 專案、環境與版本衝突

**為什麼每個環境逐鍵儲存？** 使用環境及 key 的複合主鍵可直接篩選與分頁，並獨立比較每筆版本。既有 JSON 的陣列索引在匯入時保留成鍵名。交易先鎖定環境再檢查版本，提供簡單可驗證的批次原子性，代價是同一環境的寫入會依序進行。
## Phase 05 · 快照、還原與稽核

**還原怎麼保留歷史？** 還原使用目前的版本條件更新，把舊值寫成新版本。版本快照保留型別、前後序列與刪除狀態。稽核只記錄操作、鍵、版本和操作者。三者共用同一筆交易，以資料庫約束刻意使稽核失敗可驗證回滾。
## Phase 06 · 管理介面

**如何在手機寬度保留同一套操作？** 小螢幕的導覽改為水平換行，設定表格使用較高的卡片式資料列，仍保留表格語意。Dashboard 的資料統計由 API 按環境彙總。切換主題不影響資料範圍，Production 用明確文字與具有對比的狀態辨識。
## Phase 07 · 容器與本機回復

**啟動順序怎麼驗證？** PostgreSQL 就緒後執行單次 migration 和 seed，API 通過資料庫健康檢查後才由 Nginx 對本機提供服務。使用同一個 Compose 專案的資料卷可演練切回先前映像。涉及 schema 變更的回復仍需查核相容性與資料備份。
## Phase 08 · 五分鐘演練與量測

**可以用哪些證據說明系統行為？** 以 [五分鐘面試劇本](docs/INTERVIEW-DEMO.md) 展示兩個瀏覽器的 409、Admin 還原與 Viewer 核對 Production。用 [本機驗收證據](docs/evidence/README.md) 說明量測時的資料量與併發度。結論限定同一台機器、HTTP loopback 和短時間唯讀負載。
