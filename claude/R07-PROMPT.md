# R07 給小C：縮短送出等待、內建按鈕與提示訊息的翻譯

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

用 `claude/` 的 9 個暫用檔取代或新增對應檔案、清掉暫用檔，開 Draft PR。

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
| `claude/R07-index.html` | `4858588b3b1f1eb2fa84e613db392c9c35d4fd2d` | `index.html` | `dda43c98b869e99147ba6ea2134b0fd16c72b671` |
| `claude/R07-submit.js` | `ca0ac3e0ad5c36fffb3afdc1f025433160b1160c` | `functions/api/submit.js` | `c141405a8bbba53c4a9cc949f311037f6fd11dde` |
| `claude/R07-SYNC.gs` | `0b4efb415607e5263eae8352e06f4978047aa4b3` | `GAS/SYNC.gs` | `7acc36c3360019860120a2b7b50df756a4077a51` |
| `claude/R07-I18N.gs` | `a17f89d9daa51ee036627dd12cf86cb9c78494a8` | `GAS/I18N.gs` | `26625cea213a92367badcba74f1468888513145e` |
| `claude/R07-tools.gs` | `193e202643995c3937e9455d3c496a4384751894` | `GAS/tools.gs` | `f36784c00bbbe7497671d0d2e7e2a6e1d956c9c0` |
| `claude/R07-sync-manifest.json` | `994c288a16c6fe19d1708ea96c160190ffff990d` | `GAS/sync-manifest.json` | `8e54bd1c227c103a9a2f64439d838b765ec8f3c1` |
| `claude/R07-GAS-README.md` | `43dda79cc8370f2d4427a9d8262019a0c6879327` | `GAS/README.md` | `10edb67d499f7708f1abc712e86a93522d5e977b` |
| `claude/R07-README.md` | `798170db1635756798897424ab69445f13aa7d0c` | `README.md` | `d717689018cde36e65e05721ded50f09d0a8aa70` |
| `claude/R07-ui-text.json` | `b1faedb8765f3a2d7cc26bdd3f1c2379c80d12ef` | `ui-text.json` | （新檔案） |

`SYNC.gs`、`I18N.gs`、`tools.gs` 是 CRLF 換行，其他是 LF，請勿轉換。

## T2 建立分支

從最新的 `main` 建立 `feature/r07-faster-submit`。

## T3 Commit 1：網站（三個檔案必須在同一個 commit）

更新 `index.html`、`functions/api/submit.js`，新增 `ui-text.json`。
commit 訊息：`網站：提前完成機器人驗證以縮短送出等待、內建按鈕與提示訊息的翻譯（R07）`

## T4 Commit 2：Apps Script（四個檔案必須在同一個 commit）

更新 `GAS/SYNC.gs`、`GAS/I18N.gs`、`GAS/tools.gs`、`GAS/sync-manifest.json`。
commit 訊息：`Apps Script：按鈕與提示訊息改用網站內建翻譯（R07）`

## T5 Commit 3：說明文件

更新 `README.md`、`GAS/README.md`。
commit 訊息：`文件：ui-text.json 說明（R07）`

## T6 Commit 4：清理暫用檔

刪除 `claude/` 裡所有 `R07-` 開頭的檔案（含本指令）。**保留 `claude/README.md`**。
commit 訊息：`交接暫存：清理 claude/（R07）`

## T7 檢查

- 9 個目的地檔案的 blob SHA 與上表的來源相同。
- `main` 與分支相比：只修改 8 個檔案、新增 `ui-text.json`、刪除 `claude/R07-*`。
- `claude/` 只剩 `README.md`。
- `functions/api/form.js`、`tailwind.css`、`GAS/RepoSync.gs`、`GAS/MAIN.gs`、`GAS/SETUP.gs` 沒有變動。

## T8 開 Draft PR

- base `main`，head `feature/r07-faster-submit`
- 標題：`R07：縮短送出等待、內建按鈕與提示訊息的翻譯`
- 內容：列出修改與新增的檔案，並註明「合併後：用試算表選單『檢查並更新程式』更新，再執行選單 1、選單 2」。
- `mergeable` 在 PR 剛建立時可能是 `false` 或空白，等 30 秒後重新查詢，回報第二次的結果。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R07
PR：<連結>
分支／最新 commit：feature/r07-faster-submit @ <SHA>
任務：T1～T8 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
