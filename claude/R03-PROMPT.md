# R03 給小C：整理 repo（副檔名改為 .gs、補說明文件）

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

把 4 個 `.gs.txt` 改名為 `.gs`（內容不變）、更新對照表與說明文件、清掉暫用檔、保留 `claude/` 資料夾，開 Draft PR。

## 規則

1. 只做這裡列出的事。發現其他問題寫在回報的「建議」，不要順手改。
2. 不得改寫、重新輸入、格式化或「修正」檔案內容。用 Git Data API 直接引用下表的 blob SHA。
3. 不直接 commit 到 `main`，不合併 PR。
4. 實際狀態和這份指令不符（SHA 不同、檔案不存在）時，停下來回報，不要自行取捨。
5. 不要在 PR、commit 或回報裡寫出任何密鑰的值。
6. 沒有實際執行的檢查寫「未執行」，不要寫成通過。

## T1 確認檔案

從最新的 `main` 確認下面兩張表的 blob SHA 都相符。

表 A：改名（內容不變，直接沿用原本的 blob SHA）

| 原路徑 | 新路徑 | blob SHA |
|---|---|---|
| `GAS/I18N.gs.txt` | `GAS/I18N.gs` | `2ccc3643cc5c8f889f2fb8c2e3dc1d0bf9d7634b` |
| `GAS/MAIN.gs.txt` | `GAS/MAIN.gs` | `333e440ddbce9c0a9c4c3f25cbd0f5d48770aadf` |
| `GAS/SYNC.gs.txt` | `GAS/SYNC.gs` | `cd86d40b56ae309ddf8cab0dd34a41dcf775118e` |
| `GAS/tools.gs.txt` | `GAS/tools.gs` | `6eb089a8fecc64db3305c1a4f39bb41a320e8636` |

表 B：從暫用檔更新

| 來源（main） | 來源 blob SHA | 目的地 | 目的地目前的 blob SHA |
|---|---|---|---|
| `claude/R03-sync-manifest.json` | `98c8c27883434f830db08f916c6d4f5a3ad46275` | `GAS/sync-manifest.json` | `fe6ddcb37a60f644651037ded8e6f30536094d70` |
| `claude/R03-GAS-README.md` | `8e7f9c17f9bbf51f75b92666f72e6e4f976794fe` | `GAS/README.md` | `623df9b33f28e719a8a6151cdf40095281e02573` |
| `claude/R03-README.md` | `54670e138b9fb6f9014b743d72067f714a6e47d3` | `README.md` | `11be09aab1474f04f269ed2c11e22dfb4cdccf24` |
| `claude/R03-claude-README.md` | `16970acbc3c360204e395566ed4a3b73b634e6cc` | `claude/README.md` | （新檔案） |

## T2 建立分支

從最新的 `main` 建立 `feature/r03-tidy`。

## T3 Commit 1：改名與對照表（必須在同一個 commit）

依表 A 用原 blob SHA 建立 4 個新路徑並刪除 4 個原路徑，同時更新 `GAS/sync-manifest.json`。`.gs` 檔是 CRLF 換行，請勿轉換。
commit 訊息：`Apps Script：.gs.txt 改名為 .gs，更新對照表（R03）`

## T4 Commit 2：說明文件

更新 `GAS/README.md`、`README.md`，新增 `claude/README.md`。
commit 訊息：`文件：repo 說明、每天自動匯入、claude/ 資料夾說明（R03）`

## T5 Commit 3：清理暫用檔

刪除 `claude/` 裡所有 `R03-` 開頭的檔案（含本指令）。**保留 `claude/README.md`**，資料夾才會留在 repo。
commit 訊息：`交接暫存：清理 claude/（R03）`

## T6 檢查

- `GAS/` 只有 8 個檔案：`I18N.gs`、`MAIN.gs`、`README.md`、`RepoSync.gs`、`SETUP.gs`、`SYNC.gs`、`sync-manifest.json`、`tools.gs`，沒有 `.txt`。
- `sync-manifest.json` 列出的 6 個 `path` 都存在。
- 目的地檔案的 blob SHA 與兩張表相同。
- `claude/` 只剩 `README.md`。
- `index.html`、`style.css`、`functions/api/form.js`、`GAS/RepoSync.gs`、`GAS/SETUP.gs` 沒有變動。

## T7 開 Draft PR

- base `main`，head `feature/r03-tidy`
- 標題：`R03：整理 repo，.gs.txt 改名為 .gs`
- 內容：列出改名與更新的檔案，並註明「程式內容不變；合併後在 Apps Script 執行 checkRepoUpdate，應顯示完全相同」。

## T8 回報

依下面格式回報。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R03
PR：<連結>
分支／最新 commit：feature/r03-tidy @ <SHA>
任務：T1～T8 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
