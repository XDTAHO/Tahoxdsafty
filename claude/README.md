# claude/：更新用的暫用檔

這裡只放本說明，以及當輪上傳、等著搬到正確位置的 `Rxx-*` 檔案。每一輪完成後 `Rxx-*` 會刪除，**本說明保留**。

| 角色 | 負責 |
|---|---|
| 專案擁有者 | 決策、上傳 `Rxx-*`、合併 PR、操作 Cloudflare 與 Apps Script |
| Claude | 撰寫與測試程式、寫 `Rxx-PROMPT.md`、審查 PR |
| 小C（ChatGPT） | 依 `Rxx-PROMPT.md` 建分支、搬移檔案、清理暫用檔、開 Draft PR、回報 |

## 每一輪的流程

1. Claude 提供 `Rxx-*` 檔案。
2. 專案擁有者在 GitHub 打開這個資料夾 →「Add file」→「Upload files」→ 拖入檔案 → commit 到 `main`。
3. 小C 讀取 `claude/Rxx-PROMPT.md` 並執行。
4. Claude 審查；專案擁有者合併 PR 並刪除分支。
