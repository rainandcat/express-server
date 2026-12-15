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

1. **0:00–0:45**　用兩個獨立的瀏覽器視窗登入 Editor。從 **Dashboard** 選 **Interview demo** 的 **Staging**，核對設定總量與型別，再用 **View settings** 回列表。搜尋 `feature.banner`，兩邊都按 **Quick edit**，確認 V1、`Hello`。
2. **0:45–2:00**　第一個視窗儲存 `Staging update` 成為 V2。第二個視窗填入 `Colleague draft` 再儲存，看到 409 提示與目前版本。確認同事草稿還在輸入欄。
3. **2:00–3:30**　Admin 從 Staging **Dashboard** 的最近異動進入 `feature.banner` 的 **History**，核對 V1 與 V2。點 **Restore earlier version**，確認環境與目標版本後建立 V3 `Hello`。到 **Audit** 以 Restore 篩選，從事件開啟版本，再用 **Back to audit** 回到原篩選。
4. **3:30–4:15**　Viewer 確認 Staging 為 `Hello`，切到 Production 並核對 `Production stable`。
5. **4:15–5:00**　用手機寬度查看版本的逐行差異，再說明為何舊版本仍可查閱。若還有時間，可用 **Import settings** 預覽含錯誤列的 JSON，確認寫入前可以取消。

重跑初始化指令會重建 **Interview demo** 的環境與其示範設定、快照和稽核。帳號及其他專案保留。畫面操作見 [Phase 09 改版對照](evidence/phase-09/README.md)，先前容器演練的各步驟耗時見 [Phase 08 量測](evidence/interview-runs.json)。
