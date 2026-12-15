# 交付對照

| 需求 | 主要交付 | 驗收證據 |
| --- | --- | --- |
| R01 | npm workspaces、Vue 3 與 TypeScript | Phase 00 `4daf35f`、Phase 01 `737f602`。乾淨安裝、CRUD 及深層路由重整。 |
| R02 | PostgreSQL、Prisma、舊資料匯入 | Phase 02 `26a44bd`。重複 migration/seed、13 筆比對、交易回滾、API 重啟後可讀。 |
| R03 | 登入、權杖輪替與專案角色 | Phase 03 `86b8e90`、Phase 04 `b18579d`。驗證 401、403、角色變更及跨專案拒絕。 |
| R04 | 多環境、型別、分頁與批次操作 | Phase 04 `b18579d`。四型別往返、批次原子性、兩個瀏覽器的 409 與草稿保留。 |
| R05 | 不可覆寫快照、還原與稽核 | Phase 05 `8898060`。還原 V4、稽核篩選及資料庫失敗注入。 |
| R06 | Dashboard、主題、鍵盤與響應式 | Phase 06 `605022f`。[390、768、1440 px 的深淺色證據](evidence/README.md)，對話框焦點回復。 |
| R07 | Compose、CI、本機回復及演練 | Phase 07 `58ff5a9`。Phase 08 驗證依 [階段紀錄](../AGENT-LOOP.md) 與 [演練輸出](evidence/interview-runs.json)。 |
| R08 | 管理介面、行內編輯及版本比較 | Phase 09 `b8b8b41`。[雙主題、三種寬度與操作證據](evidence/phase-09/README.md)。 |
| R09 | 雙語首頁及可重錄的電商示範 | Phase 10 [展示區](../README.md#demo)。執行 `npm run demo:capture` 重建截圖、雙視窗 GIF 與三段錄影。 |

驗收範圍為本機。GitHub Actions 的工作流程以 actionlint 與本機等效步驟驗證。正式環境部署與外部發布需要另外授權。效能量測僅代表本機測試條件。
