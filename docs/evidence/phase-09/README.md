# Phase 09 改版對照

改版前後均由 Chromium 對同一組獨立 Staging 示範資料擷取畫面。包含五筆設定、字串、數字 0、布林 false、巢狀 JSON 和兩版導覽設定。實際事件時間依各次執行而異。

| 畫面 | 寬度 | 淺色 | 深色 |
| --- | ---: | --- | --- |
| Dashboard | 390 px | [改版前](before/dashboard-light-390.png) · [改版後](after/dashboard-light-390.png) | [改版前](before/dashboard-dark-390.png) · [改版後](after/dashboard-dark-390.png) |
| Dashboard | 768 px | [改版前](before/dashboard-light-768.png) · [改版後](after/dashboard-light-768.png) | [改版前](before/dashboard-dark-768.png) · [改版後](after/dashboard-dark-768.png) |
| Dashboard | 1440 px | [改版前](before/dashboard-light-1440.png) · [改版後](after/dashboard-light-1440.png) | [改版前](before/dashboard-dark-1440.png) · [改版後](after/dashboard-dark-1440.png) |
| Resources | 390 px | [改版前](before/resources-light-390.png) · [改版後](after/resources-light-390.png) | [改版前](before/resources-dark-390.png) · [改版後](after/resources-dark-390.png) |
| Resources | 768 px | [改版前](before/resources-light-768.png) · [改版後](after/resources-light-768.png) | [改版前](before/resources-dark-768.png) · [改版後](after/resources-dark-768.png) |
| Resources | 1440 px | [改版前](before/resources-light-1440.png) · [改版後](after/resources-light-1440.png) | [改版前](before/resources-dark-1440.png) · [改版後](after/resources-dark-1440.png) |
| Diff | 390 px | [改版前](before/diff-light-390.png) · [改版後](after/diff-light-390.png) | [改版前](before/diff-dark-390.png) · [改版後](after/diff-dark-390.png) |
| Diff | 768 px | [改版前](before/diff-light-768.png) · [改版後](after/diff-light-768.png) | [改版前](before/diff-dark-768.png) · [改版後](after/diff-dark-768.png) |
| Diff | 1440 px | [改版前](before/diff-light-1440.png) · [改版後](after/diff-light-1440.png) | [改版前](before/diff-dark-1440.png) · [改版後](after/diff-dark-1440.png) |

登入頁另附 [改版前](before/login.png) 與 [改版後](after/login.png)。

## 操作狀態

- [Production 刪除確認](after/production-confirmation.png)
- [409 與保留草稿](after/inline-conflict.png)
- [JSON 錯誤定位](after/json-error.png)
- [還原後的稽核時間軸](after/audit-restore.png)

以 PowerShell 在根目錄執行以下命令會將重新擷取的圖片寫入 `test-results`。測試使用獨立 PostgreSQL，會檢查三種視窗寬度的頁面水平溢出。

```powershell
$env:PHASE09_CAPTURE = 'after'
npm.cmd run test:e2e
Remove-Item Env:PHASE09_CAPTURE
```
