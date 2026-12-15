# 五分鐘面試演練

從根目錄依 [本機容器說明](LOCAL-DEPLOY.md) 啟動服務。初始化前先使用這個專用 Compose 專案與它自己的資料庫 volume。

```powershell
docker compose -p config-manager run --rm -e ALLOW_DEMO_RESET=true -e DEMO_PASSWORD=local-interview-demo init node dist/database.js demo
```

開啟 http://127.0.0.1:8080 。三個帳號共用本機示範密碼 `local-interview-demo`。

| 帳號 | 角色 |
| --- | --- |
| `demo-editor@example.test` | Editor，可寫設定 |
| `demo-admin@example.test` | Admin，可還原及查閱稽核 |
| `demo-viewer@example.test` | Viewer，可讀設定與版本 |

1. **0:00–0:45**　用兩個獨立的瀏覽器視窗登入 Editor，選 **Interview demo** 的 **Staging** 並開啟 `feature.banner`。兩邊都是 V1、`Hello`。
2. **0:45–2:00**　第一個視窗儲存 `Staging update` 成為 V2。第二個視窗填入 `Colleague draft` 再儲存，看到 409 提示。按 **Reload current version** 可看新值並保留草稿。
3. **2:00–3:30**　Admin 到 Staging 的 **History** 選 V1 與 V2。點 **Restore earlier version** 並確認，建立 V3 `Hello`。到 **Audit** 以 Restore 篩選，核對操作者和版本。
4. **3:30–4:15**　Viewer 確認 Staging 為 `Hello`，切到 Production 並核對 `Production stable`。
5. **4:15–5:00**　說明為何舊版本仍能查閱，以及如何用資料庫約束注入稽核寫入失敗來驗證回滾。

重跑初始化指令會重建 **Interview demo** 的環境與其示範設定、快照和稽核。帳號及其他專案保留。自動演練的各步驟耗時見 [實際量測](evidence/interview-runs.json)。
