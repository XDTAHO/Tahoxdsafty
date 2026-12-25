# R05 給小C：送出不再卡住、新選單、發佈前檢查

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

用 `claude/` 的 6 個暫用檔取代對應檔案、清掉暫用檔，開 Draft PR。

## 規則

1. 只做這裡列出的事。發現其他問題寫在回報的「建議」，不要順手改。
2. 不得改寫、重新輸入、格式化或「修正」檔案內容。用 Git Data API 直接引用下表的 blob SHA。
3. 不直接 commit 到 `main`，不合併 PR。
4. 實際狀態和這份指令不符（SHA 不同、檔案不存在）時，停下來回報，不要自行取捨。
5. 不要在 PR、commit 或回報裡寫出任何密鑰的值。
6. 沒有實際執行的檢查寫「未執行」，不要寫成通過。

## T1 確認檔案

從最新的 `main` 確認來源與目的地目前的 blob SHA 都相符：

| 來源（main） | 來源 blob SHA | 取代 | 取代前的 blob SHA |
|---|---|---|---|
| `claude/R05-index.html` | `8ac564da9c6e072e08d299b9a5f8074ec2dcc147` | `index.html` | `f3b23ee593d39f7cef1bc1a5ec34669a1b9e071a` |
| `claude/R05-SYNC.gs` | `c767083d248ab68bf0a1e6cda8a376d68aa6e90e` | `GAS/SYNC.gs` | `cd86d40b56ae309ddf8cab0dd34a41dcf775118e` |
| `claude/R05-I18N.gs` | `91d204f0207b903209edf15abfaf0d2cf99557b4` | `GAS/I18N.gs` | `2ccc3643cc5c8f889f2fb8c2e3dc1d0bf9d7634b` |
| `claude/R05-tools.gs` | `8de0928bafc33de5bd288c53634da642930a5b93` | `GAS/tools.gs` | `69b20385a6ddb4d4ae9754c8f53b7e11b743fccb` |
| `claude/R05-sync-manifest.json` | `943098bc355f5a56ce8a07924d460d1299341c45` | `GAS/sync-manifest.json` | `52664a8e33a977baf7fcf62ca83efb552572a2b4` |
| `claude/R05-GAS-README.md` | `9d5f831ebb21b0959f91439042527cae01864d1c` | `GAS/README.md` | `23eaa8d64c4425b30dfd308badf3babf627c64f2` |

`SYNC.gs`、`I18N.gs`、`tools.gs` 是 CRLF 換行，其他是 LF，請勿轉換。

## T2 建立分支

從最新的 `main` 建立 `feature/r05-form-menu`。

## T3 Commit 1：表單網頁

更新 `index.html`。
commit 訊息：`網站：斷線時提示並自動重送、檢查 Email、依手機語言顯示（R05）`

## T4 Commit 2：Apps Script

更新 `GAS/SYNC.gs`、`GAS/I18N.gs`、`GAS/tools.gs`、`GAS/sync-manifest.json`（四個檔案必須在同一個 commit）。
commit 訊息：`Apps Script：新選單、發佈前檢查、系統狀態、開放／關閉表單（R05）`

## T5 Commit 3：說明文件

更新 `GAS/README.md`。
commit 訊息：`文件：新選單與工作表注意事項（R05）`

## T6 Commit 4：清理暫用檔

刪除 `claude/` 裡所有 `R05-` 開頭的檔案（含本指令）。**保留 `claude/README.md`**。
commit 訊息：`交接暫存：清理 claude/（R05）`

## T7 檢查

- 6 個目的地檔案的 blob SHA 與上表的來源相同。
- `main` 與分支相比：只修改上表 6 個目的地檔案，只刪除 `claude/R05-*`。
- `claude/` 只剩 `README.md`。
- `functions/api/form.js`、`GAS/RepoSync.gs`、`GAS/MAIN.gs`、`GAS/SETUP.gs`、`README.md` 沒有變動。

## T8 開 Draft PR

- base `main`，head `feature/r05-form-menu`
- 標題：`R05：送出不再卡住、新選單、發佈前檢查`
- 內容：列出修改的檔案，並註明「合併後：用試算表選單『檢查並更新程式』更新，再執行選單 1、選單 2」。
- `mergeable` 在 PR 剛建立時可能是 `false` 或空白，等 30 秒後重新查詢，回報第二次的結果。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R05
PR：<連結>
分支／最新 commit：feature/r05-form-menu @ <SHA>
任務：T1～T8 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
