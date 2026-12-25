# R02 給小C：更新 SYNC（金鑰改用指令碼屬性、匯入回覆改善）

Repo：`XDTAHO/Tahoxdsafty`（公開，`main` 合併後 Cloudflare Pages 會自動部署，表單已上線）

## 目標

用 `claude/` 的 2 個暫用檔取代 `GAS/` 的對應檔案，清掉暫用檔，開 Draft PR。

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
| `claude/R02-SYNC.gs` | `cd86d40b56ae309ddf8cab0dd34a41dcf775118e` | `GAS/SYNC.gs.txt` | `bc9d0f4c00d3402595b0417e87acaa7b2ddf1fc1` |
| `claude/R02-GAS-README.md` | `623df9b33f28e719a8a6151cdf40095281e02573` | `GAS/README.md` | `cd7a27ef45b21c719ef8a40559610a1d27186786` |

目的地檔名維持 `GAS/SYNC.gs.txt`，不要改成 `.gs`。`SYNC` 是 CRLF 換行，請勿轉換。

## T2 建立分支

從最新的 `main` 建立 `feature/r02-sync-key`。

## T3 Commit 1：更新 SYNC

用 blob SHA 更新 `GAS/SYNC.gs.txt`（mode `100644`）。
commit 訊息：`Apps Script：發佈金鑰改用指令碼屬性、匯入回覆不重複並支援新題目（R02）`

## T4 Commit 2：更新說明

用 blob SHA 更新 `GAS/README.md`。
commit 訊息：`文件：GAS 說明補上指令碼屬性與匯入回覆（R02）`

## T5 Commit 3：清理暫用檔

刪除 `claude/` 裡所有 `R02-` 開頭的檔案（含本指令）。其他檔案不動。
commit 訊息：`交接暫存：清理 claude/（R02）`

## T6 檢查

- 分支上 2 個目的地檔案的 blob SHA 與上表的來源相同。
- `main` 與分支相比：只修改 `GAS/SYNC.gs.txt`、`GAS/README.md`，只刪除 `claude/R02-*`，其他檔案沒有變動。

## T7 開 Draft PR

- base `main`，head `feature/r02-sync-key`
- 標題：`R02：發佈金鑰改用指令碼屬性、匯入回覆改善`
- 內容：列出修改的 2 個檔案，並註明「合併後需在 Apps Script 執行 checkRepoUpdate → applyRepoUpdate」。

## 回報（PR 留言，並在對話貼一份給專案擁有者轉給 Claude）

```text
回報：R02
PR：<連結>
分支／最新 commit：feature/r02-sync-key @ <SHA>
任務：T1～T7 各自完成／未完成與原因
變更檔案：<清單>
SHA 驗證：<全部相符／不符的檔案>
待確認問題：<無，或逐條列出>
建議：<無，或逐條列出>
```
