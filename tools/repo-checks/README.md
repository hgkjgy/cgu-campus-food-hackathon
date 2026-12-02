# repo-checks

把 `AGENTS.md` 裡能機器判斷的規矩寫成檢查，隨 `npm run check` 一起跑。檢查函式都是純函式：輸入檔案路徑與內容，輸出違規清單 `{rule, file, line, message}`。

## 規則與 AGENTS.md 的對應

| 規則 | 檢查 | AGENTS.md |
|---|---|---|
| 禁止的檔名（環境檔、`*.pem`、`*.key`、`*.db`、`*.sqlite*`；`.env.example` 例外） | `hygiene.ts` | 第 18 行：不提交金鑰、本機資料庫 |
| 金鑰樣式（私鑰標頭、AWS、`sk-`、`ghp_`、`AUTH_SECRET`、`AIR_API_KEY` 的實際值） | `hygiene.ts` | 第 18 行 |
| 個人絕對路徑（macOS、Windows、Git Bash 家目錄；不含 `/home/`，會誤判路由與 Dockerfile） | `hygiene.ts` | 第 18 行 |
| 衝突標記（`<<<<<<<`、`>>>>>>>` 單獨就算；`=======` 要三種齊全才算） | `hygiene.ts` | 第 20 行：以 Git 差異等檢查驗證 |
| Markdown 相對連結指到的檔案要存在 | `links.ts` | 第 20 行：以連結檢查驗證文件 |
| 後端功能有程式就要有測試 | `test-slot.ts` | 第 20 行：高影響邏輯要有測試 |
| 前後端原始碼只能是 TypeScript | `test-slot.ts` | 第 10 行：不自行變更共用規格 |
| 前後端不互相匯入（含 `import()`） | `eslint.config.js` | 第 10 行 |
| 狀態值與時段只在 `contract/enums.ts` 定義（聯集的直接成員；`Extract`、`Exclude` 不擋） | `eslint.config.js` | 第 10 行 |
| 正式前端不匯入 `data/demo-data.json` | `eslint.config.js` | 第 19 行：假資料只供開發 |
| 路徑只差大小寫（含目錄層） | `portability.ts` | 無對應條文：隊伍有人用 Windows、有人用 macOS，檢查跨平台 |
| npm scripts 不用不能跨平台的寫法（`rm`、`cp`、`mv`、`mkdir -p`、`export`、`cat`、`touch`、行內環境變數、單引號；以 `&&`、`\|\|`、`;`、`\|`、`&` 切段） | `portability.ts` | 無對應條文：跨平台 |
| `.githooks/` 的檔案第一行是 `#!/bin/sh`，且不含 CR | `portability.ts` | 無對應條文：跨平台 |
| `.githooks/` 已追蹤的檔案在 git 裡的模式是 `100755` | `portability.ts` | 無對應條文：hook 要能執行 |

二進位檔與 `package-lock.json` 不掃內容，但檔名仍檢查。

## 怎麼跑

- 全部：`npm run check`
- 只跑這些檢查的測試：`npm run test -- tools/repo-checks`
- `portability.ts` 對真正的 repo 的案例放在 `portability.test.ts`，不在 `repo.test.ts`（它需要 `.githooks/` 的檔案清單與 git index 模式）。
- `repo.test.ts` 對真正的 repo 跑全部檢查，違規數必須為 0。檢查範圍是已追蹤的檔案，加上未追蹤且未被 `.gitignore` 忽略的檔案（`git ls-files --cached --others --exclude-standard`），所以新檔在 `git add` 之前就會被掃到；工作區已刪除的檔案略過。

## 怎麼新增規則

1. 在對應的檔案（`hygiene.ts`、`links.ts`、`test-slot.ts`）加一個純函式或樣式，訊息用繁體中文，說明違反哪條規矩與怎麼修。
2. 在同名的 `*.test.ts` 加一個會紅的壞樣本，和一個不該誤判的好樣本。測試裡的金鑰、絕對路徑樣本要用字串拼接組出來，原始碼本身才不會被自己的掃描抓到。
3. 在 `repo.test.ts` 接上新檢查，確認真正的 repo 仍是 0 違規。
4. ESLint 類規則加在 `eslint.config.js`，並在 `eslint-rules.test.ts` 用 ESLint Node API 加壞樣本。注意同一批檔案上相同的規則名稱，後面的設定會整個蓋掉前面的，要合併成同一份。
5. 規則寧可少而準：拿不準會不會誤判的樣式不要加。
