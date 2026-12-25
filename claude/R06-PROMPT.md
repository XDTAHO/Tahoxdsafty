# R06 給小C：伺服器端送出檢查、記錄語言與版本、固定樣式檔

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

用 `claude/` 的 10 個暫用檔取代或新增對應檔案、清掉暫用檔，開 Draft PR。

## 規則

1. 只做這裡列出的事。發現其他問題寫在回報的「建議」，不要順手改。
2. 不得改寫、重新輸入、格式化或「修正」檔案內容。用 Git Data API 直接引用下表的 blob SHA。
3. 不直接 commit 到 `main`，不合併 PR。
4. 實際狀態和這份指令不符（SHA 不同、檔案不存在）時，停下來回報，不要自行取捨。
5. 不要在 PR、commit 或回報裡寫出任何密鑰的值。
6. 沒有實際執行的檢查寫「未執行」，不要寫成通過。

## T1 確認檔案

從最新的 `main` 確認來源與目的地目前的 blob SHA 都相符；標示「新檔案」的，確認目的地目前不存在：

| 來源（main） | 來源 blob SHA | 目的地 | 目的地目前的 blob SHA |
|---|---|---|---|
| `claude/R06-index.html` | `dda43c98b869e99147ba6ea2134b0fd16c72b671` | `index.html` | `8ac564da9c6e072e08d299b9a5f8074ec2dcc147` |
| `claude/R06-form.js` | `b27987c54e7777f459dcf7b9f99299a46ffc4c68` | `functions/api/form.js` | `ef99a4043043d57ea0e44392cf2bf99b48f519cb` |
| `claude/R06-SYNC.gs` | `7acc36c3360019860120a2b7b50df756a4077a51` | `GAS/SYNC.gs` | `c767083d248ab68bf0a1e6cda8a376d68aa6e90e` |
| `claude/R06-I18N.gs` | `26625cea213a92367badcba74f1468888513145e` | `GAS/I18N.gs` | `91d204f0207b903209edf15abfaf0d2cf99557b4` |
| `claude/R06-tools.gs` | `f36784c00bbbe7497671d0d2e7e2a6e1d956c9c0` | `GAS/tools.gs` | `8de0928bafc33de5bd288c53634da642930a5b93` |
| `claude/R06-sync-manifest.json` | `8e54bd1c227c103a9a2f64439d838b765ec8f3c1` | `GAS/sync-manifest.json` | `943098bc355f5a56ce8a07924d460d1299341c45` |
| `claude/R06-GAS-README.md` | `10edb67d499f7708f1abc712e86a93522d5e977b` | `GAS/README.md` | `9d5f831ebb21b0959f91439042527cae01864d1c` |
| `claude/R06-README.md` | `d717689018cde36e65e05721ded50f09d0a8aa70` | `README.md` | `f1a3b4a2792ba1af6d22e1b363d461e3306e606f` |
| `claude/R06-submit.js` | `c141405a8bbba53c4a9cc949f311037f6fd11dde` | `functions/api/submit.js` | （新檔案） |
| `claude/R06-tailwind.css` | `0e8d1b8e71a3e182ebfb96b95c071e6769b55a1c` | `tailwind.css` | （新檔案） |

`SYNC.gs`、`I18N.gs`、`tools.gs` 是 CRLF 換行，其他是 LF，請勿轉換。

## T2 建立分支

從最新的 `main` 建立 `feature/r06-server-submit`。

## T3 Commit 1：網站（四個檔案必須在同一個 commit）

更新 `index.html`、`functions/api/form.js`，新增 `functions/api/submit.js`、`tailwind.css`。
commit 訊息：`網站：回覆由伺服器檢查後寫入、機器人驗證、成功畫面顯示姓名與時間、固定樣式檔（R06）`

## T4 Commit 2：Apps Script（四個檔案必須在同一個 commit）

更新 `GAS/SYNC.gs`、`GAS/I18N.gs`、`GAS/tools.gs`、`GAS/sync-manifest.json`。
commit 訊息：`Apps Script：記錄填寫語言與表單版本、發佈紀錄、回覆時間可排序（R06）`

## T5 Commit 3：說明文件

更新 `README.md`、`GAS/README.md`。
commit 訊息：`文件：Cloudflare 設定、樣式檔與回覆欄位（R06）`

## T6 Commit 4：清理暫用檔

刪除 `claude/` 裡所有 `R06-` 開頭的檔案（含本指令）。**保留 `claude/README.md`**。
commit 訊息：`交接暫存：清理 claude/（R06）`

## T7 檢查

- 10 個目的地檔案的 blob SHA 與上表的來源相同。
- `main` 與分支相比：只修改 8 個檔案、新增 2 個檔案、刪除 `claude/R06-*`。
- `claude/` 只剩 `README.md`。
- `GAS/RepoSync.gs`、`GAS/MAIN.gs`、`GAS/SETUP.gs` 沒有變動。

## T8 開 Draft PR

- base `main`，head `feature/r06-server-submit`
- 標題：`R06：伺服器端送出檢查、記錄語言與版本、固定樣式檔`
- 內容：列出修改與新增的檔案，並註明「合併前先在 Cloudflare 設定 README 列出的變數」。不要寫出任何變數的值。
- `mergeable` 在 PR 剛建立時可能是 `false` 或空白，等 30 秒後重新查詢，回報第二次的結果。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R06
PR：<連結>
分支／最新 commit：feature/r06-server-submit @ <SHA>
任務：T1～T8 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
