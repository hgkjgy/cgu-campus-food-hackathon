# 後端功能分區

Next.js 已初始化，啟動方式見根目錄 README。資料庫已實作，身分機制尚未實作，由 D 負責；各負責人在自己的功能分區實作功能，路由檔放在 `app/api`。

| 目錄 | 負責人 |
| --- | --- |
| features/vendors、features/menu | A |
| features/applications、features/events、features/wishes | B |
| features/orders | C |
| features/reports、features/reviews | E |
| shared | D |
| tests | 各功能負責人，E 協助驗收 |

排程、金額與權限檢查需在後端執行。API 契約見 ../docs/api-contract.md，共同範例資料見 ../data/demo-data.json。

## 資料庫

- 功能程式用 `backend/shared/db` 的 `getDb()` 取得資料庫；測試用 `createTestDb()`，每次拿到獨立的記憶體資料庫。
- 資料存在 `work/pglite`，可用環境變數 `DATABASE_URL` 改資料夾；資料夾是空的時候，第一次啟動會自動匯入範例資料。要重置回範例資料，先停掉服務再執行 `npm run db:reset`（只會刪本專案建立的資料庫資料夾）。
- 登入用的 `user_credentials`（密碼雜湊）與 `sessions` 兩張表不在範例資料裡，`clearAllData` 會一併清空。`admin_001` 的初始密碼由環境變數 `SEED_ACCOUNT_PASSWORD`（至少 12 個字元）在開啟預設資料庫時寫入，已有密碼則不蓋掉。
- 資料夾一次只能由一個行程開啟，不要同時開兩個服務（例如兩個 `npm run dev`）。
- 交易裡不要呼叫外部服務。
- 交易的回呼裡一律用回呼給的 `tx` 查詢，不能用 `db` 或再呼叫 `getDb()`，否則會互相等待而卡住。
- `count(*)` 與 `avg()` 讀出來不是數字，查詢時轉成 `::int`、`::float8`。
- 資料表定義有變動時，已經存在的本機資料庫不會自動更新；拉到有改資料表的版本後，先停掉服務再執行 `npm run db:reset`。新增的資料表會在啟動時自動建立，不用重置；改既有資料表的欄位或限制才需要。
- 違反唯一限制時，用 `isUniqueViolation` 判斷，並回 409。
- `GET /api/health` 會實際查一次資料庫，`npm run verify` 也會驗它。

拍菜單草稿與確認上架放在 features/menu；確認取餐放在 features/orders。許願去重與已取餐訂單評論資格都由後端檢查。
