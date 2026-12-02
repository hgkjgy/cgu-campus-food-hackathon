# 共同開發流程

所有成員使用同一個遠端儲存庫。各自 clone 後在自己的分支工作，再透過 Pull Request 整合。

## 第一次加入

1. 接受 GitHub 協作者邀請。
2. 在儲存庫的 Code 選單複製 HTTPS clone 網址，在自己的電腦 clone。
3. 進入專案，閱讀 README、開發規則、API 約定及團隊分工。
4. 依選定框架設定環境；實際安裝及啟動方式以 README 為準。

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

目前沒有預設強制的 GitHub 分支保護、審查人數或 CI 檢查；以上為團隊協議。框架與測試指令確定後再加入必要的自動檢查。
