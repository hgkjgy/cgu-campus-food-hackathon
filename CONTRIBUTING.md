# 共同開發流程

所有成員使用同一個遠端儲存庫。各自 clone 後在自己的分支工作，再透過 Pull Request 整合。

## 第一次加入

1. 專案已公開，任何人可查看及 clone；需要推送功能分支的成員，先接受 GitHub 協作者邀請。
2. 在儲存庫的 Code 選單複製 HTTPS clone 網址，在自己的電腦 clone。
3. 進入專案，閱讀 README、開發規則、API 約定及團隊分工。
4. 依 README 環境表安裝 Node.js 24 並執行 `npm ci`。

## 用比賽的 AIR 金鑰執行 Codex 任務

先在 Astra 對話討論需求與計畫。確認要實作的工作後，用專案的啟動器把任務交給 AIR 的 `gpt-6.2-sol`。每次啟動都有獨立的 Codex 設定目錄，只有這個程序使用比賽金鑰與 `https://air.cgu.edu.tw/mercuryapi/v1`。

在 macOS 或 Linux 安裝 Python 3 與 Codex CLI，然後從專案根目錄操作。

1. 在長庚 AIR 領取個人金鑰，執行 `tools/air-codex/air-codex --setup`，看到終端提示再貼上。輸入時畫面不顯示金鑰。啟動器會建立權限為 `600`、已由 Git 忽略的 `.env.air.local`。已有這個檔案就從下一步開始。[長庚 AIR 金鑰與連線說明](https://air.cgu.edu.tw/mercuryapi/)
2. 執行 `tools/air-codex/air-codex --check`。啟動器會在空目錄請模型算一道加法。看到「Codex CLI 回答正確」就代表模型可用。
3. 把已確認的任務寫在引號中。

```sh
tools/air-codex/air-codex "閱讀 docs/api-contract.md 和 docs/team-tasks.md，列出廠商從菜單辨識到確認上架會呼叫的 API，以及各自的負責人。"
```

[專案的 Codex 設定](tools/air-codex/air-codex.toml) 預設要求 Fast。比賽時的實測送出 `service_tier: "priority"`，AIR 回報 `"default"`，該次使用標準速度。`--check` 只驗證模型能回答。比賽結束後，刪除 `.env.air.local` 即可移除專案內的金鑰副本。

## 開始工作

確認目前沒有未處理的修改後，更新主分支：

```sh
git switch main
git pull --ff-only
```

從下表選擇自己的分支名稱，第一次建立時執行對應指令：

| 成員 | 第一次建立分支 |
| --- | --- |
| A | `git switch -c feat/a-vendor` |
| B | `git switch -c feat/b-admin` |
| C | `git switch -c feat/c-student` |
| D | `git switch -c feat/d-platform` |
| E | `git switch -c feat/e-reports` |

已存在的分支直接用 `git switch 分支名稱` 切換，不要重複建立。

## 提交與推送

- 先用 `git status` 確認修改範圍。
- 僅暫存本次任務檔案；提交訊息說明具體變更，例如「新增廠商申請送出」。
- A 的第一次推送範例如下，其他成員替換成自己的分支名稱：

```sh
git push -u origin feat/a-vendor
```

- 在 GitHub 建立合併至 `main` 的 Pull Request，填寫範本。
- `main` 受分支保護，至少需要 1 位具寫入權限的其他成員核准；PR 作者不能核准自己的變更。
- 新增提交後須重新取得核准，並在合併前解決所有討論。管理者也適用上述規則，不能直接推送或略過 PR。
- 合併前確認沒有金鑰、錯誤產生檔、未處理衝突或與規格不一致的 API。
- 共用介面變更要請使用該介面的成員一起確認。

## 同步別人的變更

先提交自己的修改，再於功能分支執行：

```sh
git fetch origin
git merge origin/main
```

遇到衝突時，與相關檔案負責人確認內容，不直接整份覆蓋。不要 force push 到 `main` 或覆寫其他人的提交。

## 整合節奏

- 每小時至少整合一次。
- 合併前由功能負責人自行操作；合併後由 D 或指定整合人確認全系統可啟動。
- E 使用共同後端與資料庫進行跨頁驗收，將結果記在 `docs/acceptance.md`。
- 第三小時前應完成完整流程；四個半小時後停止新增功能。

GitHub 已強制執行 `main` 的 PR、1 人核准、舊核准失效、討論解決、管理者適用及禁止強制推送／刪除規則。每個 Pull Request 與 `main` 的推送都會在 Linux 與 Windows 跑 CI（`npm run check` 與 `npm run verify`）；CI 尚未設成分支保護的必過檢查，合併前要自己確認兩格都是綠的。

## 本機檢查

- `npm ci` 會自動安裝專案的 git hook（放在 `.githooks/`）：commit 前跑快的檢查，push 前擋下直推 `main` 並跑完整檢查。
- 提交前可自行執行 `npm run check`（ESLint、型別檢查、測試）。
- 檢查規則的說明在 `contract/README.md` 與 `tools/repo-checks/README.md`。
- Node.js 版本固定 24。Windows 可到 `https://nodejs.org/dist/latest-v24.x/` 下載 `.msi` 安裝檔，或用 nvm-windows 執行 `nvm install 24`、`nvm use 24`；官網首頁的最新版不是 24。
- 只用 npm，不用 yarn、pnpm、bun。加套件用 `npm install <套件>`（會自動寫入精確版本），`package.json` 與 `package-lock.json` 一起提交。
- 合併前執行 `npm run verify`：建置後啟動伺服器並抓首頁，確認應用真的跑得起來。它比 `npm run check` 慢，所以不放進 git hook。
