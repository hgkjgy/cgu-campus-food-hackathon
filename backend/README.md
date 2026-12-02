# 後端功能分區

此目錄目前是協作骨架，尚無可執行服務。選定框架後由 D 初始化資料庫、身分機制與路由註冊，各負責人實作自己的功能。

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
