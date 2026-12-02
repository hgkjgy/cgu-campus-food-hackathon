# 後端功能分區

此目錄目前是協作骨架，尚無可執行服務。選定框架後由 D 初始化資料庫、身分機制與路由註冊，各負責人實作自己的功能。

| 目錄 | 負責人 |
| --- | --- |
| features/vendors、features/menu | A |
| features/applications、features/events | B |
| features/orders | C |
| features/reports | E |
| shared | D |
| tests | 各功能負責人，E 協助驗收 |

排程、金額與權限檢查需在後端執行。API 契約見 ../docs/api-contract.md，共同範例資料見 ../data/demo-data.json。
