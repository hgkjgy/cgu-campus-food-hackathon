# 校園餐車進駐與預訂平台

長庚大學六小時黑客松共用開發專案。目標是完成廠商拍菜單上架、進駐申請、校方核准、學生許願餐車種類、預訂取餐、評論與廠商統計的完整流程。

遠端儲存庫：[GitHub 公開專案](https://github.com/hgkjgy/cgu-campus-food-hackathon)。任何人均可查看及 clone，推送功能分支仍須有協作者權限。

校方從 `/login` 選擇「校方」並登入後，進入 `/admin/applications` 審核進駐申請。側欄可切換至 `/admin/events` 的月曆及 `/admin/wishes` 的許願排行。要查看展示資料，可在這三個網址加上 `?demo=1`。

## 開始前先讀

1. [開發規則](docs/development-rules.md)：功能範圍、欄位、權限、排程與計算規則。
2. [頁面與互動規格](docs/ui-spec.md)：九組畫面、拍菜單上架、餐車許願與取餐後評論。
3. [團隊分工](docs/team-tasks.md)：A／B／C／D／E 的工作與交付介面。
4. [API 約定](docs/api-contract.md)：端點、輸入輸出與錯誤處理。
5. [驗收清單](docs/acceptance.md)：核心流程與預期結果。
6. [共同開發流程](CONTRIBUTING.md)：分支、提交、Pull Request 與整合方式。

使用 Codex 開發時，先閱讀根目錄的 [AGENTS.md](AGENTS.md)。

## 六小時必要成果

- 廠商有獨立商品上架畫面，可手動新增，或拍攝／上傳菜單取得辨識草稿，確認名稱與價格後批次上架。
- 廠商可設定資料並提出進駐申請。
- 校方可核准或退回申請；核准時建立場次並阻擋排程衝突。
- 學生可依餐車種類許願及取消；校方可查看種類票數與排行。
- 學生可查詢場次、選餐並建立預訂。
- 廠商確認取餐後，學生可為自己的訂單填寫一次星等與文字評論。
- 廠商可查看自己場次的訂單、餐點份數及預訂金額。
- 重新整理頁面後，資料仍由後端取得。

校方主動邀請與廠商回覆列為核心完成後的延伸功能。完整註冊、付款、通知、照片評論及商家回覆暫不列入必要驗收。

新增功能的範圍為單張菜單辨識、固定餐車種類與每筆已取餐訂單一次評論。各流程的正式服務驗收條件見[驗收清單](docs/acceptance.md)。

## 目錄

```text
app/                                D 協調：Next.js 的頁面與 API 路由檔，只當薄薄一層；畫面放 frontend/src/，伺服端邏輯放 backend/
frontend/src/features/vendor/       A：廠商畫面
frontend/src/features/admin/        B：校方畫面
frontend/src/features/student/      C：學生畫面
frontend/src/shared/                D 協調：共用介面與工具
frontend/src/services/              D 協調：共用 API 呼叫
backend/features/vendors/          A：廠商資料
backend/features/menu/             A：菜單
backend/features/applications/     B：申請與審核
backend/features/events/           B：場次
backend/features/wishes/           B：餐車種類、許願與排行
backend/features/orders/           C：訂單
backend/features/reports/          E：統計
backend/features/reviews/          E：取餐後評論
backend/shared/                    D：資料庫、身分權限、排程共用邏輯
backend/tests/                     各功能負責人：必要自動測試
data/demo-data.json                共用範例資料及預期統計
docs/                              規格、分工、驗收與開發紀錄
```

框架已選定 Next.js（App Router）。採用上述配置：`app/` 放框架要求的路由檔，功能實作留在 `frontend/` 與 `backend/`；不要同時建立兩套功能實作。

## 環境設定

複製 `.env.example` 為本機 `.env`，由 D 在選定框架後補上實際設定方式。範例檔不含真實金鑰。

| 項目 | 目前狀態 |
| --- | --- |
| 前端框架與版本 | Next.js 16.4.6（App Router）、React 19.3.1、TypeScript 6.0.3 |
| 後端框架與版本 | Next.js 16.4.6 的路由處理（`app/api`），邏輯放在 `backend/` |
| 資料庫及版本 | PGlite（行程內的 PostgreSQL，隨 `npm ci` 安裝，不用另外安裝資料庫） |
| 安裝依賴指令 | `npm ci`（需要 Node.js 24；版本不符時安裝會直接失敗；Windows 不需要 WSL） |
| 啟動前端指令 | `npm run dev`（同一個 Next.js 服務，`http://localhost:3000`） |
| 啟動後端指令 | `npm run dev`（同一個 Next.js 服務，`http://localhost:3000`） |
| 匯入範例資料指令 | 第一次啟動自動匯入；重置用 `npm run db:reset` |
| 測試指令 | `npm run check`（ESLint、型別檢查、測試；CI 跑同一條） |
| 驗證指令 | `npm run verify`（建置後啟動並抓首頁；CI 也會跑） |

`data/demo-data.json` 是共用測試資料。第一次開啟空的 PGlite 或執行 `npm run db:reset` 時會自動匯入。

## 校方帳號登入

帳密、登入狀態和業務資料都存在同一個 PGlite（`DATABASE_URL` 指定資料夾）。範例帳號（`admin_001`、`vendor_user_001`–`vendor_user_005`、`student_001`、`student_002`）共用 `SEED_ACCOUNT_PASSWORD`（至少 12 字元）：開啟資料庫時，還沒有密碼的帳號會以它建立，既有密碼不會被蓋掉。三種角色都從 `/login` 登入，學生與餐車輸入帳號識別碼，校方可輸入展示 Email 或帳號 ID。用 Node.js 24 執行 `npm ci` 後，可依下列步驟測試。

1. 停止開發伺服器，執行 `npm run db:reset`。指令會清除 `DATABASE_URL` 指定的本機專案資料庫（預設 `work/pglite`），並重建校方帳號與範例資料。
2. 執行 `npm run dev`，在本機開啟 `/login` 並選「校方」，或直接開啟 `/admin/login`。首次重設會為 `admin@cgu.example`（對應 `admin_001`）產生測試密碼，保存在 Git 忽略的 `.env.development.local`。在 localhost 按「帶入校方測試帳密」後按「登入」即可。若已自行設定 `SEED_ACCOUNT_PASSWORD`，請手動輸入該密碼（至少 12 字元）。
3. 在「進駐申請審核」核准「測試餐車甲」的 `application_008`。打開「場次排程」，即可在 2026 年 12 月 7 日看到蘊德樓晚餐場次。

重設會清除之前的審核和登入狀態，方便重新測試。正式環境請自行設定密碼並使用 HTTPS。

## 共同開發

主分支為 `main`，已設定 GitHub 分支保護。每人從最新 `main` 建立功能分支，透過 Pull Request 合併，至少需 1 位具寫入權限的其他成員核准；新增提交會使舊核准失效，合併前須解決討論。禁止直接推送、強制推送及刪除 `main`，規則也套用管理者。每個 Pull Request 會在 Linux 與 Windows 跑 CI（`npm run check` 與 `npm run verify`）。

隊友可直接使用 GitHub 的 Code 按鈕複製 HTTPS 網址並 clone；要推送自己的功能分支，仍須接受儲存庫協作者邀請。

```sh
git clone https://github.com/hgkjgy/cgu-campus-food-hackathon.git
cd cgu-campus-food-hackathon
```

開發進度與賽前準備紀錄放在 [docs/progress.md](docs/progress.md)。
