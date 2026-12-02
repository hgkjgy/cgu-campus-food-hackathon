# API 約定

所有路徑以 `/api` 開頭，JSON 欄位採 `snake_case`。本檔是待實作的共用契約，不代表端點已可呼叫。

## 共通格式與權限

成功回傳 `{"data": ...}`，清單回傳 `{"data": []}`；失敗回傳 `{"error": {"code": "...", "message": "..."}}`。

| HTTP | 用途 |
| --- | --- |
| 200 | 查詢或更新成功 |
| 201 | 新增成功 |
| 400 | 格式錯誤、缺欄位、非法數量或日期 |
| 401 | 未登入 |
| 403 | 身分正確但無權操作 |
| 404 | 資料不存在 |
| 409 | 排程衝突或狀態不允許 |
| 500 | 未預期錯誤；細節寫入後端紀錄 |

除健康檢查外，所有端點需有可辨識的登入身分。身分由後端機制取得，不信任客戶端自行傳入的角色、廠商或學生識別碼。登入端點及 session／token 方式在框架選定後由 D 補入。

## 端點總表

| 方法 | 路徑 | 權限與範圍 | 負責人 |
| --- | --- | --- | --- |
| GET | /api/health | 不需登入 | D |
| GET | /api/vendors/me | vendor，自家資料 | A |
| PATCH | /api/vendors/me | vendor，自家資料 | A |
| GET | /api/menu-items | 已登入；見下方查詢條件 | A |
| POST | /api/menu-items | vendor，自家菜單 | A |
| PATCH | /api/menu-items/{id} | vendor，自家餐點 | A |
| GET | /api/applications | vendor 僅自家；admin 全部 | B |
| POST | /api/applications | vendor | B |
| PATCH | /api/applications/{id} | admin | B |
| GET | /api/events | 已登入 | B |
| POST | /api/orders | student | C |
| GET | /api/orders | student 僅自己；vendor 僅自家場次；admin 全部 | C |
| GET | /api/reports/events/{event_id} | vendor 僅自家場次；admin 全部 | E |

## 健康檢查

`GET /api/health` 回傳 HTTP 200：

```json
{"data":{"status":"ok"}}
```

## 廠商資料

`GET /api/vendors/me` 回傳目前登入者的廠商：

```json
{"data":{"id":"vendor_001","name":"測試餐車甲"}}
```

`PATCH /api/vendors/me` 接受必填且非空的 `name`，成功回傳 HTTP 200 與更新後資料。此版不接收 `user_id` 或讓客戶端指定其他廠商。

## 菜單

`GET /api/menu-items?event_id=event_001` 回傳該場次廠商的菜單。廠商管理自己的菜單時可不帶 `event_id`，此時後端依登入者取得自家菜單；其他角色未指定場次時回傳 400。

```json
{"data":[{"id":"item_001","vendor_id":"vendor_001","name":"招牌餐盒","unit_price":80}]}
```

`POST /api/menu-items` 接受 `name`（非空字串）及 `unit_price`（正整數）。`PATCH /api/menu-items/{id}` 接受其中至少一個欄位，規則相同。廠商歸屬由登入狀態取得，成功分別回傳 201／200 與餐點物件。無權修改別家餐點回傳 403。

## 申請

`POST /api/applications`：

```json
{"location_id":"location_001","service_date":"2026-12-05","slot":"lunch"}
```

場地必須存在，日期不得早於臺北當日，時段只接受 `lunch`／`dinner`。後端設定 `vendor_id`、`status=pending`、`reject_reason=null`，成功回傳 201：

```json
{"data":{"id":"application_002","vendor_id":"vendor_002","location_id":"location_001","service_date":"2026-12-05","slot":"lunch","status":"pending","reject_reason":null}}
```

申請可以先送出已有人申請的時段；是否衝突在核准時依已建立場次判定。

`GET /api/applications` 接受可選 `status`。vendor 只能取得自家資料，admin 可取得全部；成功回傳申請物件陣列。

`PATCH /api/applications/{id}` 接受以下其中一種：

```json
{"status":"approved"}
```

```json
{"status":"rejected","reject_reason":"該日期暫不開放進駐"}
```

退回理由為必填非空字串。只接受目前為 pending 的申請。核准時依申請的廠商、場地、日期及時段建立場次，與狀態更新在同一交易完成；成功回傳 200：

```json
{"data":{"application":{"id":"application_002","vendor_id":"vendor_002","location_id":"location_001","service_date":"2026-12-05","slot":"lunch","status":"approved","reject_reason":null},"event":{"id":"event_002","application_id":"application_002","vendor_id":"vendor_002","location_id":"location_001","service_date":"2026-12-05","slot":"lunch"}}}
```

退回時使用相同外層結構，`application` 為更新後完整物件、`event` 為 null。重複審核回傳 409／`INVALID_STATUS`，不新增場次。

若排程衝突，回傳 409，申請狀態維持 pending：

```json
{"error":{"code":"SCHEDULE_CONFLICT","message":"這個場地與時段已有其他廠商。"}}
```

上方成功例是假設時段尚未被占用；共同範例資料中 application_002 的時段已被 event_001 占用，核准它應得到衝突。

## 場次

`GET /api/events?service_date=2026-12-05` 的日期為必填；格式錯誤回傳 400。結果只含成功建立的場次，不把待審申請當成場次。

```json
{"data":[{"id":"event_001","application_id":"application_001","vendor_id":"vendor_001","vendor_name":"測試餐車甲","location_id":"location_001","service_date":"2026-12-05","slot":"lunch"}]}
```

第一版不另設直接建立場次的端點。主動邀約功能完成後，再定義其建立與確認流程。

## 建立訂單

`POST /api/orders`：

```json
{"event_id":"event_001","items":[{"menu_item_id":"item_001","quantity":2}]}
```

items 至少一筆，同一餐點在同一請求中只能出現一次。quantity 必須為正整數；餐點須屬於場次廠商。後端依臺北時間判定尚未超過該場次結束時間，逾時回傳 409／`ORDERING_CLOSED`。學生識別碼由登入狀態取得。

後端取得當下單價與名稱，計算總額並在交易中存入訂單與明細。成功回傳 201，格式與訂單查詢的單一物件相同：

```json
{"data":{"id":"order_003","event_id":"event_001","student_id":"student_001","total_amount":160,"created_at":"2026-12-05T10:30:00+08:00","items":[{"menu_item_id":"item_001","item_name":"招牌餐盒","unit_price":80,"quantity":2}]}}
```

unit_price、student_id、total_amount 不是客戶端可指定的輸入。跨廠商餐點、重複餐點或非法數量回傳 400／`VALIDATION_ERROR`。

## 查詢訂單

`GET /api/orders?event_id=event_001` 回傳訂單物件陣列，每個物件包含下單時名稱、單價與數量。student 省略 event_id 時列自己的訂單；vendor 必須指定自家場次；admin 可指定場次或列全部。

查詢結果依登入角色過濾。廠商指定別家場次回傳 403。第一版不處理訂單取消及退款，因此清單只含成功建立的訂單。

## 場次統計

`GET /api/reports/events/event_001`：

```json
{"data":{"event_id":"event_001","order_count":2,"portion_count":3,"total_amount":240,"items":[{"menu_item_id":"item_001","item_name":"招牌餐盒","unit_price":80,"quantity":3,"total_amount":240}]}}
```

total_amount 在畫面顯示為「預訂金額」。單品統計按 `menu_item_id + item_name + unit_price` 分組，避免下單後改名或改價時混用不同歷史價格。

無訂單時三項總計均為 0，items 為 []。廠商只能查自家場次；admin 可查全部。統計讀取訂單與明細，不讀取菜單現價重新計算。

## 變更紀錄

初版契約隨協作骨架建立。實作前補入身分機制及執行方式；其餘欄位、路徑與狀態變更須通知使用端。
