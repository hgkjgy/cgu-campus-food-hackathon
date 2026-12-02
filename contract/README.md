# contract/

資料契約：狀態值、時段與十個業務實體的 Zod schema，是欄位形狀的唯一來源；型別用 `z.infer` 匯出。後端、前端與測試都從 `contract/index.ts` 匯入。

- 只儲存實體，不包含 `docs/api-contract.md` 的端點請求與回應。
- 欄位一律 `snake_case`，識別碼是字串，金額與數量是正整數，物件用 `z.strictObject`，多餘欄位會被擋。
- 場地與餐車種類沒有固定清單，id 只驗字串。
- `data/demo-data.json` 必須符合這裡的 `demoDataSchema`，由 `demo-data.test.ts` 把關。
- 與 `backend/shared/`、`frontend/src/shared/` 無關，那兩個是各自的共用程式。

誰能改：契約變更要先和全體協作者講好，並同步更新 `docs/development-rules.md`、`data/demo-data.json` 與測試；不要在單一功能的分支裡私自改欄位。
