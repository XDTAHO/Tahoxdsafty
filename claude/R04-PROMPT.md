# R04 給小C：試算表選單可更新程式、發佈只接受正式網址

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

用 `claude/` 的 6 個暫用檔取代對應檔案、刪除未使用的 `style.css`、清掉暫用檔，開 Draft PR。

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
| `claude/R04-RepoSync.gs` | `09b4967babfc6507b445f8a922fea0cc73e75f8f` | `GAS/RepoSync.gs` | `1d6605acb15c643617065dadaab83d88533c029d` |
| `claude/R04-tools.gs` | `69b20385a6ddb4d4ae9754c8f53b7e11b743fccb` | `GAS/tools.gs` | `6eb089a8fecc64db3305c1a4f39bb41a320e8636` |
| `claude/R04-sync-manifest.json` | `52664a8e33a977baf7fcf62ca83efb552572a2b4` | `GAS/sync-manifest.json` | `98c8c27883434f830db08f916c6d4f5a3ad46275` |
| `claude/R04-form.js` | `ef99a4043043d57ea0e44392cf2bf99b48f519cb` | `functions/api/form.js` | `4caf97c1c8b291bb1d5abb9a442feed3659ece3c` |
| `claude/R04-GAS-README.md` | `23eaa8d64c4425b30dfd308badf3babf627c64f2` | `GAS/README.md` | `8e7f9c17f9bbf51f75b92666f72e6e4f976794fe` |
| `claude/R04-README.md` | `f1a3b4a2792ba1af6d22e1b363d461e3306e606f` | `README.md` | `54670e138b9fb6f9014b743d72067f714a6e47d3` |

另外確認根目錄 `style.css` 的 blob SHA 是 `a8a30c5a7d8411e71b5f468d230fc8ba400beef7`。

`GAS/tools.gs` 是 CRLF 換行，其他是 LF，請勿轉換。

## T2 建立分支

從最新的 `main` 建立 `feature/r04-menu-update`。

## T3 Commit 1：Apps Script

更新 `GAS/RepoSync.gs`、`GAS/tools.gs`、`GAS/sync-manifest.json`（三個檔案必須在同一個 commit）。
commit 訊息：`Apps Script：試算表選單可檢查、更新與退回程式（R04）`

## T4 Commit 2：網站發佈端

更新 `functions/api/form.js`。
commit 訊息：`網站：發佈只接受正式網址（R04）`

## T5 Commit 3：刪除未使用的檔案

刪除根目錄的 `style.css`。
commit 訊息：`網站：刪除未使用的 style.css（R04）`

## T6 Commit 4：說明文件

更新 `GAS/README.md`、`README.md`。
commit 訊息：`文件：從試算表選單更新程式（R04）`

## T7 Commit 5：清理暫用檔

刪除 `claude/` 裡所有 `R04-` 開頭的檔案（含本指令）。**保留 `claude/README.md`**。
commit 訊息：`交接暫存：清理 claude/（R04）`

## T8 檢查

- 6 個目的地檔案的 blob SHA 與上表的來源相同。
- `main` 與分支相比：只修改上表 6 個目的地檔案，只刪除 `style.css` 與 `claude/R04-*`。
- `claude/` 只剩 `README.md`。
- `index.html`、`GAS/SYNC.gs`、`GAS/MAIN.gs`、`GAS/I18N.gs`、`GAS/SETUP.gs` 沒有變動。

## T9 開 Draft PR

- base `main`，head `feature/r04-menu-update`
- 標題：`R04：試算表選單可更新程式、發佈只接受正式網址`
- 內容：列出修改與刪除的檔案，並註明「合併後：在 Apps Script 執行 checkRepoUpdate → applyRepoUpdate（最後一次用編輯器更新），再用試算表選單 1 發佈一次」。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R04
PR：<連結>
分支／最新 commit：feature/r04-menu-update @ <SHA>
任務：T1～T9 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
