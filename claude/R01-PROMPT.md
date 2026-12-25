# R01 給小C：新增 RepoSync（從 GitHub 更新 Apps Script）

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

把 `claude/` 的 3 個暫用檔搬到 `GAS/`，清掉暫用檔，開 Draft PR。這一輪只新增檔案，不修改任何既有檔案。

## 規則

1. 只做這裡列出的事。發現其他問題寫在回報的「建議」，不要順手改。
2. 不得改寫、重新輸入、格式化或「修正」檔案內容。用 Git Data API 直接引用下表的 blob SHA。
3. 不直接 commit 到 `main`，不合併 PR。
4. 實際狀態和這份指令不符（SHA 不同、檔案不存在、目的地已有檔案）時，停下來回報，不要自行取捨。
5. 不要在 PR、commit 或回報裡寫出任何密鑰的值。
6. 沒有實際執行的檢查寫「未執行」，不要寫成通過。

## T1 確認來源檔案

從最新的 `main` 讀 `claude/`，確認 blob SHA 完全相同：

| 來源（main） | 目的地 | blob SHA |
|---|---|---|
| `claude/R01-RepoSync.gs` | `GAS/RepoSync.gs` | `1d6605acb15c643617065dadaab83d88533c029d` |
| `claude/R01-sync-manifest.json` | `GAS/sync-manifest.json` | `fe6ddcb37a60f644651037ded8e6f30536094d70` |
| `claude/R01-GAS-README.md` | `GAS/README.md` | `cd7a27ef45b21c719ef8a40559610a1d27186786` |

## T2 建立分支

從最新的 `main` 建立 `feature/r01-reposync`。

## T3 Commit 1：新增 3 個檔案

用上表的 blob SHA 建立 tree（mode `100644`，`base_tree` 用分支目前的 tree）。
commit 訊息：`Apps Script：新增 RepoSync，從 GitHub 檢查並更新程式碼（R01）`

## T4 Commit 2：清理暫用檔

刪除 `claude/` 裡所有 `R01-` 開頭的檔案（含本指令 `claude/R01-PROMPT.md`，如果有上傳）。其他檔案不動。
commit 訊息：`交接暫存：清理 claude/（R01）`

## T5 檢查

- 分支上 3 個目的地檔案的 blob SHA 與上表相同。
- `main` 與分支相比：只新增 `GAS/RepoSync.gs`、`GAS/sync-manifest.json`、`GAS/README.md`，只刪除 `claude/R01-*`。
- `index.html`、`style.css`、`functions/api/form.js`、`GAS/` 原有的 5 個檔案都沒有變動。

## T6 開 Draft PR

- base `main`，head `feature/r01-reposync`
- 標題：`R01：新增 RepoSync，從 GitHub 檢查並更新 Apps Script`
- 內容：列出新增的 3 個檔案，並註明「不修改網站與既有 GAS 程式；Apps Script 端的設定步驟見 GAS/README.md」。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R01
PR：<連結>
分支／最新 commit：feature/r01-reposync @ <SHA>
任務：T1～T6 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
