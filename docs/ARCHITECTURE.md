# 架構

本機有兩個入口。開發時由 Vite 代理 API。容器模式由 Nginx 提供 Vue 的靜態建置與深層連結，並代理同一份 REST API。瀏覽器維持同源請求。

```mermaid
flowchart LR
    U["Browser · Vue 3 + Pinia"] --> P["Vite or Nginx"]
    P --> A["Express · auth and project scope"]
    A --> S["Settings service · type and version checks"]
    S --> D[("PostgreSQL · Prisma")]
    A --> D
    J["Legacy JSON"] --> M["One-time import and comparison"]
    M --> D
```

每次 API 呼叫以短效 access token 識別使用者；專案授權以當下的 Membership 判斷。設定的唯一範圍為專案下的環境與鍵名。寫入時先鎖定環境，再檢查目前版本。設定值、歷史快照及稽核紀錄在同一筆交易寫入。

```mermaid
erDiagram
    User ||--o{ Session : opens
    User ||--o{ Membership : holds
    Project ||--o{ Membership : includes
    Project ||--o{ Environment : has
    Environment ||--o| ConfigDocument : imports
    Environment ||--o{ Setting : contains
    Environment ||--o{ SettingRevision : retains
    Environment ||--o{ AuditEvent : records
    User o|--o{ SettingRevision : authors
    User o|--o{ AuditEvent : performs
```

`Setting` 的主鍵是 `(environmentId, key)`。歷史的主鍵多了 `version`，刪除的版本仍可讀。稽核事件記錄動作與版本，時間、操作者及動作可篩選。部署與故障排查見 [本機容器說明](LOCAL-DEPLOY.md)。介面定義見 [OpenAPI](../packages/contracts/openapi.yaml)。
