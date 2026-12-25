# GAS/：試算表的 Apps Script 程式

程式在這個 repo 維護，試算表的 Apps Script 專案用 `RepoSync.gs` 把 `main` 的版本帶進去。方向只有 GitHub → Apps Script，不會寫回 GitHub。

| 函式（在 Apps Script 編輯器上方選單執行） | 做什麼 |
|---|---|
| `checkRepoUpdate` | 逐檔比對，在「執行記錄」列出差異。只讀，不改任何東西。 |
| `applyRepoUpdate` | 先備份成一個版本，再換成剛才檢查的那一版。檢查後 24 小時內有效。 |
| `restoreLastBackup` | 換回上一次更新前的備份。 |

不會動到：試算表資料、指令碼屬性、觸發條件、`appsscript.json`、`SECRET_KEY` 的值（沿用專案目前的值）。

`sync-manifest.json` 是對照表：`name` 是專案裡的檔名（不含 `.gs`，大小寫要相同），`path` 是 repo 的檔案。專案裡有對照表以外的檔案時會停止更新；確定要保留的檔案，把檔名加進 `keep`。

## 第一次設定（約 10 分鐘）

請用**建立觸發條件的那個 Google 帳號**操作（Apps Script 左側「觸發條件」，`installedOnEdit` 那一列的擁有者）。

1. 打開 https://script.google.com/home/usersettings ，把「Google Apps Script API」設為**開啟**。
2. 打開試算表 →「擴充功能」→「Apps Script」。
3. 點左側「總覽」，把「專案 OAuth 範圍」那一段截圖留存，第 5 步要核對。
4. 「檔案」旁的「＋」→「指令碼」→ 檔名輸入 `RepoSync` → 刪掉預設內容，貼上 repo 的 `GAS/RepoSync.gs` 全部內容 → 儲存。
5. 「專案設定」→ 勾選「在編輯器中顯示『appsscript.json』資訊清單檔案」→ 回編輯器打開 `appsscript.json`，**其他內容不動**，加入 `oauthScopes`（前一個項目結尾要有逗號）：

   ```json
   "oauthScopes": [
     "https://www.googleapis.com/auth/spreadsheets",
     "https://www.googleapis.com/auth/script.container.ui",
     "https://www.googleapis.com/auth/script.external_request",
     "https://www.googleapis.com/auth/script.projects"
   ]
   ```

   前三項是現有程式用到的權限，第四項是 RepoSync 需要的。第 3 步的截圖如果還有其他項目，也要一起加進來。如果檔案裡原本就有 `oauthScopes`，只加第四項。
6. 選 `checkRepoUpdate` →「執行」→「審查權限」→ 選帳號 →「允許」。（出現「Google 尚未驗證這個應用程式」時：「進階」→「前往…」。）
7. 授權後先確認原本的功能正常：試算表選單的 1、2、3，以及「設定」工作表 B7、B8 的核取方塊。
8. 看「執行記錄」。第一次比對若有「-」開頭的行，代表專案裡有、GitHub 沒有的程式，**先不要更新**，確認要以哪一邊為準。

## 之後每次更新

PR 合併到 `main` → `checkRepoUpdate` → 看差異 → `applyRepoUpdate` → 重新整理編輯器分頁和試算表 → 測試表單。有問題就執行 `restoreLastBackup`。

更新前請關掉其他開著同一專案的編輯器分頁；舊分頁按儲存可能把舊程式蓋回去。

## 常見問題

- **「專案的『X』看起來就是 GitHub 的『Y』」**：檔名不同。在編輯器把 X 改名為 Y，再檢查一次。
- **「找不到可沿用的值」**：專案裡的 `SECRET_KEY` 寫法和 repo 不同，更新會把它換成公開的值，所以先停止。
- **「Google Cloud 專案沒有啟用 Apps Script API」**：到 Google Cloud 主控台選一個自己管理的專案 →「API 和服務」啟用「Apps Script API」、設定 OAuth 同意畫面 → 複製「專案編號」→ Apps Script「專案設定」→「變更專案」貼上，再執行 `checkRepoUpdate` 授權。改連之後不能換回預設專案，做之前先確認。
- **貼執行記錄給別人看**：記錄會遮住 `SECRET_KEY`；指令碼屬性（含 `FIREBASE_SERVICE_ACCOUNT`）請勿截圖外傳。
