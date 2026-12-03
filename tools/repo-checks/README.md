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
| 程式檔（`.ts`、`.tsx`、`.mts`、`.cts`、`.js`、`.jsx`、`.mjs`、`.cjs`）必須在已知目錄（`app`、`backend`、`frontend`、`contract`、`tools`）內，根目錄只允許 `eslint.config.js`、`next.config.ts`、`vitest.config.ts` | `scope.ts` | 無對應條文：目錄外的程式檔不受型別檢查、測試與 lint 規則涵蓋 |
| 已知目錄都在 `tsconfig.json` 與 `tsconfig.check.json` 的 `include` 裡（寫成目錄名或 `<目錄>/**`，只涵蓋一部分不算），`exclude` 不排除任何已知目錄；`vitest.config.ts` 的 `include` 由同一份清單（`sourceRoots`）產生 | `scope.ts` | 無對應條文：清單只有一份 |
| `package.json` 四種相依欄位的版本都是精確版本（無 `^`、`~`、範圍、標籤、網址、`npm:` 別名） | `versions.ts` | 無對應條文：每個人裝到同一份版本 |
| `.npmrc` 有 `engine-strict=true` 與 `save-exact=true`（註解掉的、`[` 區段標頭之後的不算） | `versions.ts` | 無對應條文：版本不符要被擋下 |
| `.nvmrc` 與 `engines.node`（`<主版本>.x`）主版本相同，`engines.npm` 存在 | `versions.ts` | 無對應條文：本機與 CI 同一個 Node |
| 只有根目錄的 `package-lock.json`；`yarn.lock`、`pnpm-lock.yaml`、`bun.lock`、`bun.lockb`、`npm-shrinkwrap.json` 不准出現 | `versions.ts` | 無對應條文：只用 npm |
| `package-lock.json` 根項目的 `dependencies`、`devDependencies`、`engines` 與 `package.json` 相同，且 `node_modules/<名稱>` 的版本等於 `package.json` 寫的版本 | `versions.ts` | 無對應條文：lock 檔不能落後 |
| `next` 與 `@next/*` 版本相同；`react` 與 `react-dom` 版本相同 | `versions.ts` | 無對應條文：家族版本錯開會出奇怪的錯 |
| `.github/workflows/` 不寫死 `node-version:`（鍵名帶引號也算），`node-version-file` 必須是 `.nvmrc`，用了 `actions/setup-node` 就必須有 `node-version-file` | `versions.ts` | 無對應條文：Node 版本只有一個來源 |
| 只有根目錄一份 `package.json` 與 `package-lock.json`，子目錄不准有 | `versions.ts` | 無對應條文：子目錄不吃根目錄的 `.npmrc`，會寫入範圍版本 |

`scope.ts` 與 `versions.ts` 對真正的 repo 的案例放在各自的 `*.test.ts`（需要 `package-lock.json` 與 `.github/workflows/` 的內容）。

二進位檔與 `package-lock.json` 不掃內容，但檔名仍檢查。

## 兩份 tsconfig

`tsconfig.json` 的 `include` 含 `.next/types` 與 `.next/dev/types`，讓 `next build` 不必改寫它；但建置產物會隨路由增減，刪掉路由後殘留的 `.next/dev/types/validator.ts` 會讓 `tsc` 報錯。所以 `npm run typecheck` 改用 `tsconfig.check.json`：繼承前者，`include` 不含任何 `.next`，Next 的全域型別改由 `types` 提供，結果不受本機有沒有建置過影響。

## 怎麼跑

- 全部：`npm run check`
- 只跑這些檢查的測試：`npm run test -- tools/repo-checks`
- `portability.ts` 對真正的 repo 的案例放在 `portability.test.ts`，不在 `repo.test.ts`（它需要 `.githooks/` 的檔案清單與 git index 模式）。
- `repo.test.ts` 對真正的 repo 跑全部檢查，違規數必須為 0。檢查範圍是已追蹤的檔案，加上未追蹤且未被 `.gitignore` 忽略的檔案（`git ls-files --cached --others --exclude-standard`），所以新檔在 `git add` 之前就會被掃到；工作區已刪除的檔案略過。

## hook 與 CI 的腳本

判斷邏輯放在 Node 腳本，不寫在 shell 裡，這樣 Windows 與 Linux 的 CI 都能測。

- `tools/hooks/`：`.githooks/pre-push` 只呼叫 `pre-push.mjs`，所以每次 push 都需要 PATH 裡有 `node`（找不到時 hook 會印說明並擋下）。`push-decision.mjs` 的 `decidePush` 是純函式，依 git 給的標準輸入回傳 `"block"`（推到 `main`，含刪除）、`"skip"`（只有 tag 或刪除分支）或 `"check"`（跑 `npm run check`）。
- `tools/ci/`：`pr-only.mjs` 是 CI 的 `pr-only` job 呼叫的入口，查 `main` 上的 commit 是否來自已合併的 Pull Request（合併後 GitHub 可能要一分鐘以上才查得到關聯，所以最多查 6 次、間隔 20 秒，查到就停）；`merged-prs.mjs` 的 `countMergedPrs` 是純函式，負責計算符合的 PR 數。
- `tools/smoke.mjs`：`npm run verify` 建置後呼叫它，啟動 `next start` 抓首頁，確認回 200 且內容含「校園餐車平台」。它需要已建置的 `.next`，沒有自動測試，由 `npm run verify` 與 CI 實跑。

測試：`npm run test -- tools/hooks tools/ci`（`npm run check` 也會跑）。入口的測試用 `process.execPath` 起子行程；`pr-only.mjs` 的測試開本機 HTTP 伺服器，以 `GITHUB_API_URL` 指向它，並用 `PR_ONLY_RETRY_MS` 縮短重試間隔。

## 怎麼新增規則

1. 在對應的檔案（`hygiene.ts`、`links.ts`、`test-slot.ts`）加一個純函式或樣式，訊息用繁體中文，說明違反哪條規矩與怎麼修。
2. 在同名的 `*.test.ts` 加一個會紅的壞樣本，和一個不該誤判的好樣本。測試裡的金鑰、絕對路徑樣本要用字串拼接組出來，原始碼本身才不會被自己的掃描抓到。
3. 在 `repo.test.ts` 接上新檢查，確認真正的 repo 仍是 0 違規。
4. ESLint 類規則加在 `eslint.config.js`，並在 `eslint-rules.test.ts` 用 ESLint Node API 加壞樣本。注意同一批檔案上相同的規則名稱，後面的設定會整個蓋掉前面的，要合併成同一份。
5. 規則寧可少而準：拿不準會不會誤判的樣式不要加。
