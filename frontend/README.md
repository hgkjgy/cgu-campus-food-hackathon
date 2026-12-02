# 前端功能分區

此目錄目前是協作骨架，尚無可執行前端。選定框架後由 D 初始化，並將實際安裝與啟動方式寫回根目錄 README。

| 目錄 | 負責人 |
| --- | --- |
| src/features/vendor | A：申請、商品上架／拍菜單草稿、訂單與確認取餐 |
| src/features/admin | B：審核、排程、許願排行 |
| src/features/student | C：場次、餐車種類許願、預訂、我的訂單與評論 |
| src/shared | D 協調，共用元件與格式 |
| src/services | D 協調，共用 API 呼叫 |

若框架要求其他目錄結構，保留原生慣例並更新對照，不建立兩套相同功能。業務 API 契約見 ../docs/api-contract.md。

九組畫面與互動狀態見 ../docs/ui-spec.md。商品上架、學生許願及校方許願排行須有獨立入口；取餐後評論使用我的訂單內的對話框。
