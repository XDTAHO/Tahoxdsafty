# GAS/：試算表的 Apps Script 程式

程式在這個 repo 維護，試算表的 Apps Script 專案用 `RepoSync.gs` 把 `main` 的版本帶進去。方向只有 GitHub → Apps Script，不會寫回 GitHub。

| 函式（在 Apps Script 編輯器上方選單執行） | 做什麼 |
|---|---|
| `checkRepoUpdate` | 逐檔比對，在「執行記錄」列出差異。只讀，不改任何東西。 |
| `applyRepoUpdate` | 先備份成一個版本，再換成剛才檢查的那一版。檢查後 24 小時內有效。 |
| `restoreLastBackup` | 換回上一次更新前的備份。 |

不會動到：試算表資料、指令碼屬性、觸發條件、`appsscript.json`。

`sync-manifest.json` 是對照表：`name` 是專案裡的檔名（不含 `.gs`，大小寫要相同），`path` 是 repo 的檔案。專案裡有對照表以外的檔案時會停止更新；確定要保留的檔案，把檔名加進 `keep`。

## 指令碼屬性（專案設定 → 指令碼屬性）

repo 是公開的，金鑰只放在這裡，不寫進程式。

| 屬性 | 內容 |
|---|---|
| `CF_API_KEY` | 發佈表單用的金鑰，和 Cloudflare Pages 的 `CF_API_KEY` 相同（R02 起） |
| `FIREBASE_SERVICE_ACCOUNT` | 匯入回覆用的服務帳號 JSON |

更換 `CF_API_KEY`：Cloudflare 改值並重新部署 → 指令碼屬性改成同一個值 → 試算表選單 1 發佈一次確認。

## 匯入回覆

- 每批先寫入試算表，再刪除雲端；用 B 欄的 Firestore ID 判斷是否已匯入，中途失敗可以直接再執行。**請勿刪除或搬動 B 欄。**
- 「題目及選項」新增的題目會自動接在「回覆紀錄」最右邊，標題是「題目 (欄位 ID)」。標題文字可以改，但結尾的「(欄位 ID)」要保留。
- 對不到題目的內容（例如題目已刪除）放在「其他內容 (_other)」。

## 每天自動匯入

用 Apps Script 的觸發條件每天執行一次 `syncSubmissionsFromFirestore`，不需要開著試算表或電腦：

「觸發條件」→「新增觸發條件」→ 函式 `syncSubmissionsFromFirestore`、部署作業「上端」（Head）、活動來源「時間驅動」、「日計時器」、選時段、失敗通知「立即通知我」→ 儲存。

- 函式**不要**選 `menuSyncFromFirebase`：它會跳出視窗，自動執行時沒有畫面，會失敗。
- 執行結果看左側「執行項目」。失敗時 Google 會寄信給建立觸發條件的帳號；資料仍在雲端，下次會再匯入。
- 平常仍可用選單 2 或「設定」B8 手動匯入，不會重複。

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
     "https://www.googleapis.com/auth/script.external_request",
     "https://www.googleapis.com/auth/script.projects"
   ]
   ```

   前兩項是現有程式用到的權限，第三項是 RepoSync 需要的。第 3 步的截圖如果還有其他項目，也要一起加進來。如果檔案裡原本就有 `oauthScopes`，只加 `script.projects`。
6. 選 `checkRepoUpdate` →「執行」→「審查權限」→ 選帳號 →「允許」。（出現「Google 尚未驗證這個應用程式」時：「進階」→「前往…」。）
7. 授權後先確認原本的功能正常：試算表選單的 1、2、3，以及「設定」工作表 B7、B8 的核取方塊。
8. 看「執行記錄」。第一次比對若有「-」開頭的行，代表專案裡有、GitHub 沒有的程式，**先不要更新**，確認要以哪一邊為準。

## 之後每次更新

PR 合併到 `main` → `checkRepoUpdate` → 看差異 → `applyRepoUpdate` → 重新整理編輯器分頁和試算表 → 測試表單。有問題就執行 `restoreLastBackup`。

更新前請關掉其他開著同一專案的編輯器分頁；舊分頁按儲存可能把舊程式蓋回去。

## 常見問題

- **「專案的『X』看起來就是 GitHub 的『Y』」**：檔名不同。在編輯器把 X 改名為 Y，再檢查一次。
- **「找不到可沿用的值」**：專案裡的 `SECRET_KEY` 寫法和 repo 不同，更新會把它換成公開的值，所以先停止。
- **「Google Cloud 專案沒有啟用 Apps Script API」**：預設的 Cloud 專案不能用，要改連到自己的專案。這個專案已於 2026-12-25 改連 `tahoxdsafty`；換新的 Apps Script 專案時才需要再做：在 Google Cloud 啟用「Apps Script API」、設定 OAuth 同意畫面（選「外部」時要「發布應用程式」）→ Apps Script「專案設定」→「變更專案」貼上專案編號 → 執行 `checkRepoUpdate` 授權。改連之後不能換回預設專案。
- **退回到 R02 以前的版本**：舊程式讀的是寫在 `SYNC` 裡的舊金鑰，匯入正常但發佈會失敗，請盡快更新回來。
- **貼執行記錄給別人看**：指令碼屬性的值請勿截圖外傳。
