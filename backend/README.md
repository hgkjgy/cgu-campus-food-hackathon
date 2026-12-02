# 後端功能分區

Next.js 已初始化，啟動方式見根目錄 README。資料庫與身分機制尚未實作，由 D 負責；各負責人在自己的功能分區實作功能，路由檔放在 `app/api`。

| 目錄 | 負責人 |
| --- | --- |
| features/vendors、features/menu | A |
| features/applications、features/events、features/wishes | B |
| features/orders | C |
| features/reports、features/reviews | E |
| shared | D |
| tests | 各功能負責人，E 協助驗收 |

排程、金額與權限檢查需在後端執行。API 契約見 ../docs/api-contract.md，共同範例資料見 ../data/demo-data.json。

拍菜單草稿與確認上架放在 features/menu；確認取餐放在 features/orders。許願去重與已取餐訂單評論資格都由後端檢查。
