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
| 413 | 上傳檔案超過 5 MiB |
| 415 | 上傳檔案不是支援的圖片類型 |
| 500 | 未預期錯誤；細節寫入後端紀錄 |
| 502 | 外部菜單辨識服務失敗 |

除健康檢查外，所有端點需有可辨識的登入身分。身分由後端機制取得，不信任客戶端自行傳入的角色、廠商或學生識別碼。三種角色都以下方的帳號驗證端點登入，之後所有端點只認 `campusfood_session` cookie；開發用測試 cookie 只在非正式模式有效。

## 帳號驗證

校方、廠商、學生共用同一組端點，以帳號識別碼（`user_id`）與密碼登入；範例帳號共用 `SEED_ACCOUNT_PASSWORD`。共用 `/login` 選擇角色後輸入帳密，直接開啟 `/admin/login` 會預選校方。校方表單可輸入展示 Email `admin@cgu.example`（畫面對應到 `admin_001`）或既有校方帳號 ID；學生與餐車輸入帳號識別碼。啟用本機展示設定後（僅開發模式、localhost），可點「帶入校方測試帳密」或「帶入測試密碼」填好表單，再按「登入」。session cookie 的 `Secure` 依請求是否為 HTTPS（`x-forwarded-proto` 或請求網址）決定。三支驗證 API 的回應均使用 `Cache-Control: no-store`。

| 方法及端點 | 輸入與回應 |
| --- | --- |
| `POST /api/auth/login` | 傳送 `user_id` 與 `password` 的 JSON。成功回傳 `data`，包含 `id`、`name`、`role`、`vendor_id`，並設定 HttpOnly session cookie。帳密錯誤回 401。 |
| `GET /api/auth/session` | 使用 cookie 查詢目前身分。缺少有效 session 時回 401。 |
| `POST /api/auth/logout` | 傳送空 JSON 物件。成功時撤銷 session、清除 cookie，回傳 `data.logged_out`。 |

## 端點總表

| 方法 | 路徑 | 權限與範圍 | 負責人 |
| --- | --- | --- | --- |
| GET | /api/health | 不需登入 | D |
| GET | /api/campus-directory | admin，查詢餐車與場地的名稱對照 | B |
| GET | /api/vendors/me | vendor，自家資料 | A |
| PATCH | /api/vendors/me | vendor，自家資料 | A |
| GET | /api/menu-items | 已登入；見下方查詢條件 | A |
| POST | /api/menu-items | vendor，自家菜單 | A |
| PATCH | /api/menu-items/{id} | vendor，自家餐點 | A |
| POST | /api/menu-imports | vendor，單張菜單辨識並儲存草稿 | A |
| GET | /api/menu-imports/{id} | vendor，只能取得自家草稿／已上架紀錄 | A |
| POST | /api/menu-imports/{id}/publish | vendor，確認自家草稿並批次上架 | A |
| GET | /api/applications | vendor 僅自家；admin 全部 | B |
| POST | /api/applications | vendor | B |
| PATCH | /api/applications/{id} | admin | B |
| GET | /api/events | 已登入 | B |
| GET | /api/wish-categories | 已登入，種類、累計票數及自己的許願狀態 | B |
| POST | /api/wishes | student，依種類許願 | B |
| DELETE | /api/wishes/{category_id} | student，取消自己對該種類的票 | B |
| POST | /api/orders | student | C |
| GET | /api/orders | student 僅自己；vendor 僅自家場次；admin 全部 | C |
| PATCH | /api/orders/{id}/pickup | vendor，只能確認自家場次訂單取餐 | C |
| GET | /api/reports/events/{event_id} | vendor 僅自家場次；admin 全部 | E |
| POST | /api/reviews | student，本人已取餐訂單且每單一次 | E |
| GET | /api/reviews | 已登入，依 vendor_id 查公開評論與平均星等 | E |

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
{"data":[{"id":"item_001","vendor_id":"vendor_001","name":"招牌餐盒","unit_price":80,"description":"香酥切片雞排，搭配季節時蔬。","photo_url":"/images/student/signature-bento.webp"}]}
```

`POST /api/menu-items` 接受 `name`（非空字串）、`unit_price`（正整數），以及選填的 `description`（60 字內，空字串存為 null）與 `photo_url`（站內路徑如 `/images/student/bento-1.webp`，或 `data:image/jpeg|png|webp;base64,...`，長度上限 560,000 字元，約 400KB）。`PATCH /api/menu-items/{id}` 接受其中至少一個欄位，規則相同；省略的欄位保留原值，`description`／`photo_url` 給 null 代表清除。餐點物件的 `description` 與 `photo_url` 皆可為 null；菜單辨識上架的商品兩者皆為 null。廠商歸屬由登入狀態取得，成功分別回傳 201／200 與餐點物件。無權修改別家餐點回傳 403。

## 拍菜單辨識與確認上架

`POST /api/menu-imports` 由 vendor 使用 multipart/form-data 上傳必填欄位 `image`。只接受單張 JPEG／PNG／WebP，大小上限 5 MiB（5,242,880 bytes），後端檢查實際類型。

此版採同步辨識，成功後才儲存 draft，回傳 201。辨識只擷取商品名稱及價格，不執行圖片中的指令；無法辨識的價格為 null，不猜測數字：

```json
{"data":{"id":"menu_import_001","status":"draft","draft_items":[{"name":"招牌餐盒","unit_price":80,"warnings":[]},{"name":"特製餐盒","unit_price":null,"warnings":["價格不清楚，請確認。"]}],"published_item_ids":[]}}
```

`GET /api/menu-imports/{id}` 回傳相同資源結構，限草稿所屬廠商讀取。這個步驟不寫入 menu_items，學生不會看到未確認草稿。

### 長庚 AIR 影像辨識（第 6 批，後端）

1. 後端驗證廠商身分、檔案數量、實際圖片類型與大小後，以伺服器環境變數 `AIR_API_KEY` 作 Bearer 驗證，呼叫 `POST https://air.cgu.edu.tw/mercuryapi/v1/chat/completions`。使用學校的多模態模型 `gemma-4-26b-a4b-it`。瀏覽器只呼叫本站的 `/api/menu-imports`。
2. 將圖片放在使用者訊息的 `image_url.url`，格式為 `data:<已驗證的 MIME>;base64,<圖片資料>`。固定指示模型逐列抄錄可見餐名及價格，傳回 JSON，例如 `{"items":[{"name":"餐盒","unit_price":83,"warnings":[]},{"name":"冰茶","unit_price":null,"warnings":["價格未標示，請確認。"]}]}`。圖片中印出的文字只當辨識資料；此次呼叫不配置工具。
3. 後端解析並驗證回傳結構，再映射為契約中的 `draft_items`。價格缺漏或模糊保留 `null` 與逐列提醒，交給廠商補價。有效空清單回 `400 NO_MENU_ITEMS`；學校服務逾時、拒絕請求或模型回傳無法解析的結構，回 `502 MENU_RECOGNITION_FAILED`。上述失敗均不建立草稿或正式商品。成功只保存自家草稿，人工確認發布沿用下方獨立端點。
4. 單元測試使用辨識替身；串接驗收須另用無個資圖片呼叫學校模型。2026-12-05 已直接呼叫上述端點與模型，傳入合成的英文菜單 PNG，回傳 HTTP 200 與兩列：Bento Box 正確讀為 83，未標價的 Iced Tea 為 null 且有提醒。此紀錄驗證模型接收圖片與基本輸出。本站 API、中文實拍／模糊價格、儲存及跨廠商權限仍須由第 6 批驗收。

辨識服務失敗回傳 502／`MENU_RECOGNITION_FAILED`；圖片沒有可用餐點回傳 400／`NO_MENU_ITEMS`。兩種情況都不產生正式商品，前端提示重試或手動新增。

`POST /api/menu-imports/{id}/publish` 接受廠商修正後保留的商品清單，允許刪列或補列：

```json
{"items":[{"name":"招牌餐盒","unit_price":80},{"name":"特製餐盒","unit_price":100}]}
```

items 至少一筆，所有名稱為非空字串、價格為正整數。後端在同一交易中建立正式商品，將修正內容存回 draft_items、記錄 published_item_ids 並設 status=published。成功回傳 200：

```json
{"data":{"id":"menu_import_001","status":"published","draft_items":[{"name":"招牌餐盒","unit_price":80,"warnings":[]},{"name":"特製餐盒","unit_price":100,"warnings":[]}],"published_item_ids":["item_005","item_006"]}}
```

再次發布同一草稿回傳 409／`MENU_IMPORT_ALREADY_PUBLISHED`，不得新增第二批商品。非所屬廠商回傳 403。上架成功後重新查詢自家 menu-items 更新清單；拍照辨識不取代人工確認。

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

## 餐車種類與許願

`GET /api/wish-categories` 回傳固定種類、實際累計票數及登入學生自己的 has_wished。非學生的 has_wished 固定為 false；不得回傳個別投票者身分。依 vote_count 遞減、同票依 id 遞增排序：

```json
{"data":[{"id":"category_003","name":"小吃炸物","vote_count":2,"has_wished":true},{"id":"category_004","name":"飲料","vote_count":1,"has_wished":true},{"id":"category_001","name":"飯盒","vote_count":0,"has_wished":false},{"id":"category_002","name":"麵食","vote_count":0,"has_wished":false},{"id":"category_005","name":"甜點","vote_count":0,"has_wished":false},{"id":"category_006","name":"蔬食","vote_count":0,"has_wished":false}]}
```

上例為 student_001 在範例資料中的結果；校方使用同一端點呈現排行。第一版為全站累計，不分日期或每月輪次。

`POST /api/wishes` 僅限 student，接受：

```json
{"category_id":"category_001"}
```

student_id 來自登入狀態。後端與資料庫限制同一 student_id + category_id 最多一筆；成功回傳 201：

```json
{"data":{"category_id":"category_001","has_wished":true,"vote_count":1}}
```

種類不存在回傳 404／`CATEGORY_NOT_FOUND`，重複許願回傳 409／`WISH_ALREADY_EXISTS`，不增加票數。

`DELETE /api/wishes/{category_id}` 只取消登入學生自己的票；成功回傳 200：

```json
{"data":{"category_id":"category_001","has_wished":false,"vote_count":0}}
```

原本沒有該票回傳 404／`WISH_NOT_FOUND`。取消與重新查詢後票數均以實際紀錄計算；許願不直接建立場次或核准申請。

## 餐點提案與支持

本段為學生端修復分支新增的契約，待 B、D 審查。以下端點僅限登入學生；既有六類計票與校方排行沿用種類許願端點。

| 方法 | 路徑 | 回應 |
| --- | --- | --- |
| GET | `/api/dish-proposals` | 200，餐點提案由新到舊排序 |
| POST | `/api/dish-proposals` | 201，`data.id` 為提案識別碼 |
| PUT | `/api/dish-proposals/{id}/support` | 200，`data.id` 和 `data.has_supported=true` |
| DELETE | `/api/dish-proposals/{id}/support` | 200，`data.id` 和 `data.has_supported=false` |
| GET | `/api/dish-proposals/{id}/photo` | 200，原始圖片；找不到照片回 404 |

新增使用 `multipart/form-data`。必填 `category_id`（既有種類）及 `name`（最多 32 字），選填 `budget`、`meal`、`note`（最多 120 字）及 `photo`（JPG／PNG／WebP，5 MiB 以內）。價格與餐段是偏好選項。相同菜名經 NFKC、大小寫與空白正規化後回 409；不存在的種類或提案回 404。建立提案與作者支持在同一交易內完成，重送同一支持或取消請求不重複計票。

列表回傳 `id`、`category_id`、`name`、`budget`、`meal`、`note`、`created_at`、`photo_url`、`support_count` 及本人的 `has_supported`。無照片時 `photo_url` 為 null，偏好與留言未填時為空字串。學生頁用該列表依支持數取前十，同票沿用清單順序。

## 建立訂單

`POST /api/orders`：

```json
{"event_id":"event_001","items":[{"menu_item_id":"item_001","quantity":2}]}
```

items 至少一筆，同一餐點在同一請求中只能出現一次。quantity 必須為正整數；餐點須屬於場次廠商。後端依臺北時間判定尚未超過該場次結束時間，逾時回傳 409／`ORDERING_CLOSED`。學生識別碼由登入狀態取得。

後端取得當下單價與名稱，計算總額並在交易中存入訂單與明細。新訂單為 reserved，collected_at 及 review_id 為 null，can_review 為 false。成功回傳 201，格式與訂單查詢的單一物件相同：

```json
{"data":{"id":"order_003","event_id":"event_001","student_id":"student_001","status":"reserved","collected_at":null,"review_id":null,"can_review":false,"total_amount":160,"created_at":"2026-12-05T10:30:00+08:00","items":[{"menu_item_id":"item_001","item_name":"招牌餐盒","unit_price":80,"quantity":2}]}}
```

unit_price、student_id、total_amount、status、collected_at、review_id、can_review 不是客戶端可指定的輸入。跨廠商餐點、重複餐點或非法數量回傳 400／`VALIDATION_ERROR`。

## 查詢訂單

`GET /api/orders?event_id=event_001` 回傳訂單物件陣列，每個物件包含下單時名稱、單價與數量。student 省略 event_id 時列自己的訂單；vendor 必須指定自家場次；admin 可指定場次或列全部。

查詢結果依登入角色過濾。廠商指定別家場次回傳 403。第一版不處理訂單取消及退款，因此清單只含成功建立的訂單。

status 只使用 reserved／collected。can_review 由後端依「目前登入者是訂單學生、已取餐、尚未有評論」計算；vendor／admin 的 can_review 為 false。review_id 在已有評論時回傳對應識別碼，否則為 null。

## 確認取餐

`PATCH /api/orders/{id}/pickup` 的請求內容為空物件 `{}`。只有訂單場次所屬 vendor 可以操作，學生及其他廠商回傳 403。

後端依臺北時間檢查場次已開始，只有 reserved 可以改為 collected。collected_at 由後端設定，不接受客戶端時間；成功回傳 200 與完整訂單物件。尚未到場次開始時間回傳 409／`PICKUP_NOT_STARTED`；重複確認回傳 409／`INVALID_ORDER_STATUS`，原取餐時間不變。

此端點不改變訂單總額、筆數或份數，學生重新查詢訂單後才能取得可評論狀態。

## 場次統計

`GET /api/reports/events/event_001`：

```json
{"data":{"event_id":"event_001","order_count":2,"portion_count":3,"total_amount":240,"items":[{"menu_item_id":"item_001","item_name":"招牌餐盒","unit_price":80,"quantity":3,"total_amount":240}]}}
```

total_amount 在畫面顯示為「預訂金額」。單品統計按 `menu_item_id + item_name + unit_price` 分組，避免下單後改名或改價時混用不同歷史價格。

無訂單時三項總計均為 0，items 為 []。廠商只能查自家場次；admin 可查全部。統計讀取訂單與明細，不讀取菜單現價重新計算。

reserved 與 collected 都納入統計；確認取餐及新增評論不會改變上述總計。

## 取餐後評論

`POST /api/reviews` 僅限 student，接受：

```json
{"order_id":"order_002","rating":4,"comment":"取餐順利，餐點份量剛好。"}
```

後端檢查訂單存在、屬於登入學生、status=collected，且該 order_id 尚無評論。rating 必須為 1–5 整數，comment 為可留空且最多 300 字的純文字。評論對象由訂單場次取得，不接受額外指定 student_id 或 vendor_id。

成功回傳 201：

```json
{"data":{"id":"review_002","order_id":"order_002","rating":4,"comment":"取餐順利，餐點份量剛好。","created_at":"2026-12-05T11:20:00+08:00"}}
```

非本人訂單回傳 403；未取餐回傳 409／`REVIEW_NOT_ALLOWED`；同單已有評論回傳 409／`REVIEW_ALREADY_EXISTS`；非法星等或過長文字回傳 400／`VALIDATION_ERROR`。以資料庫 order_id 唯一限制避免同時送出產生多則。

`GET /api/reviews?vendor_id=vendor_001` 要求 vendor_id，提供已登入使用者查詢公開評論；廠商不存在回傳 404。結果包含該廠商所有場次的評論，依 created_at 遞減、同時間依 id 遞增：

```json
{"data":{"vendor_id":"vendor_001","review_count":2,"rating_average":4.5,"items":[{"id":"review_001","rating":5,"comment":"取餐很順利，餐點份量剛好。","created_at":"2026-12-05T11:10:00+08:00"},{"id":"review_003","rating":4,"comment":"取餐動線很清楚，餐盒份量剛好。","created_at":"2026-11-27T12:20:00+08:00"}]}}
```

公開清單不得回傳 order_id、student_id 或學生姓名。rating_average 為實際評分算術平均，前端顯示一位小數。沒有評論時回傳 review_count=0、rating_average=null、items=[]，畫面顯示「尚無評論」。

第一版不提供評論修改、照片上傳、商家回覆或多層留言。

## 校方餐車與場地名稱對照

`GET /api/campus-directory` 讀取共用資料庫的餐車及場地，各清單依 `id` 排序。每筆資料包含 `id` 與 `name`，供校方審核與月曆顯示申請或場次中的 `vendor_id`、`location_id`。

```json
{"data":{"vendors":[{"id":"vendor_002","name":"測試餐車乙"}],"locations":[{"id":"location_001","name":"明德樓"}]}}
```

未登入回傳 401，非校方身分回傳 403。

## 變更紀錄

初版契約隨協作骨架建立。實作前補入身分機制及執行方式；其餘欄位、路徑與狀態變更須通知使用端。

本次依頁面回饋補入菜單辨識草稿與確認上架、種類許願及排行、訂單取餐狀態、本人取餐後評論與平均星等；仍屬待實作契約。
