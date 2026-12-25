# 新店廠風險危害告知系統

訪客與員工用手機填寫的風險危害告知表單：https://tahoxdsafty.pages.dev/

| 位置 | 內容 |
|---|---|
| `index.html` | 表單網頁，讀取題目、把回覆送到 `/api/submit` |
| `tailwind.css` | 網頁樣式，由 `index.html` 產生，請勿手動修改 |
| `ui-text.json` | 按鈕與提示訊息的翻譯；中文要和 `index.html` 裡 `t('…')` 的文字完全相同 |
| `functions/api/form.js` | Cloudflare Pages Function `/api/form`：提供題目，並接收試算表發佈的新題目。只接受從正式網址發佈；換網址時要同時改這裡的 `PRODUCTION_HOST` 和 `GAS/SYNC.gs` 的 `WORKER_URL` |
| `functions/api/submit.js` | Cloudflare Pages Function `/api/submit`：檢查回覆（機器人驗證、題目、選項、長度），通過後寫入 Firestore |
| `GAS/` | 試算表的 Apps Script 程式，說明見 [GAS/README.md](GAS/README.md) |
| `claude/` | 每一輪更新的暫用檔，說明見 [claude/README.md](claude/README.md) |

資料流向：

- **題目**：試算表 → `/api/form`（Cloudflare KV）→ 表單網頁
- **回覆**：表單網頁 → `/api/submit` → Firestore → 試算表（匯入後清除 Firestore 的暫存）

## Cloudflare 設定

Pages → `tahoxdsafty` → Settings → Variables and Secrets（Production）。修改後要重新部署才會生效。

| 名稱 | 類型 | 內容 |
|---|---|---|
| `CF_API_KEY` | Secret | 試算表發佈用的金鑰 |
| `FIREBASE_SERVICE_ACCOUNT` | Secret | 服務帳號 JSON，寫入回覆用 |
| `TURNSTILE_SITE_KEY` | Text | Turnstile 網站金鑰 |
| `TURNSTILE_SECRET_KEY` | Secret | Turnstile 密鑰 |

另外需要 KV 綁定 `KV_BINDING`。`FIREBASE_SERVICE_ACCOUNT` 還沒設定時，網頁會改用直接寫入 Firestore 的備援方式；Firestore 規則關閉直接寫入後，備援就不能使用。

## 修改網頁樣式

改了 `index.html` 的 class 之後，要重新產生 `tailwind.css`：

```sh
printf '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n' > in.css
npx tailwindcss@3.4.17 -i in.css -o tailwind.css --content ./index.html --minify
rm in.css
```

## 部署

合併到 `main` 後 Cloudflare Pages 會自動部署網站；`GAS/` 的修改要另外在試算表選單「⚙️ 程式更新 → 檢查並更新程式」套用。

這個 repo 是公開的，請勿放入任何金鑰、密碼或回覆資料。
