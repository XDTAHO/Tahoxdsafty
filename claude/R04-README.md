# 新店廠風險危害告知系統

訪客與員工用手機填寫的風險危害告知表單：https://tahoxdsafty.pages.dev/

| 位置 | 內容 |
|---|---|
| `index.html` | 表單網頁，讀取題目、送出回覆到 Firestore |
| `functions/api/form.js` | Cloudflare Pages Function `/api/form`：提供題目，並接收試算表發佈的新題目。只接受從正式網址發佈；換網址時要同時改這裡的 `PRODUCTION_HOST` 和 `GAS/SYNC.gs` 的 `WORKER_URL` |
| `GAS/` | 試算表的 Apps Script 程式，說明見 [GAS/README.md](GAS/README.md) |
| `claude/` | 每一輪更新的暫用檔，說明見 [claude/README.md](claude/README.md) |

資料流向：

- **題目**：試算表 → `/api/form`（Cloudflare KV）→ 表單網頁
- **回覆**：表單網頁 → Firestore → 試算表（匯入後清除 Firestore 的暫存）

合併到 `main` 後 Cloudflare Pages 會自動部署網站；`GAS/` 的修改要另外在試算表選單「⚙️ 程式更新 → 檢查並更新程式」套用。

這個 repo 是公開的，請勿放入任何金鑰、密碼或回覆資料。
