# 全站視覺風格

學生、廠商、校方共用這一份。色調以 [issue #10](https://github.com/hgkjgy/cgu-campus-food-hackathon/issues/10) 票選的「校園餐車 × 復古插畫」為準，數值只定義在 `frontend/src/shared/tokens.css`。不要改這些色碼，也不要另做第二套主色。

## 色調

| 用途 | 用這份變數 |
| --- | --- |
| 頁面底 | `--paper` |
| 卡片 | `--white`、邊框 `--line`、陰影 `--shadow` |
| 內文／次要文字 | `--ink`／`--muted` |
| 主按鈕、選取、品牌點綴 | `--amber`，字用 `#382a19` |
| 標題、目前位置、靛藍印墨 | `--navy`、`--navy-dark` |
| 成功、已完成、已許願 | `--green`，淡底用 `#e7f7f1` |
| 等待、需要注意的數字 | `--orange`、`--orange-soft` |
| 拒絕、刪除 | `--danger` `#9c4540`，淡底 `--danger-soft` `#f8ebe8` |

`--danger` 已經在 `tokens.css`。`--danger-soft` 與共用按鈕 class（`btn-danger`）還沒補上；新畫面不要自己寫死紅色。

側欄維持 `app/globals.css` 現有的亮琥珀底。內容區不要再鋪大面積亮黃或靛藍。卡片圓角約 16px，按鈕 12px；只有狀態膠囊用全圓。內文用 `--font-sans`，海報式標題才用 `--font-serif`。

不引入 Bootstrap 或其他 UI 套件。狀態色只做小標籤與對應按鈕，不當頁面大底。

## 按鈕

同一種操作全站用同一個 class，不要因為換頁就換顏色。一個區塊只有一顆主按鈕。

| 操作 | class | 預設 | hover |
| --- | --- | --- | --- |
| 送出、儲存、確認、頁面上的主要前往 | `btn btn-primary` | 琥珀填滿、深褐字 `#382a19` | 底色改 `#ffc35b`，字色不變 |
| 取消、返回、關閉、查看這類次要動作 | `btn btn-outline` | 透明底、`--navy` 框與字 | 填滿 `--navy`、白字 |
| 接受、核准、標記完成 | `btn btn-accept` | `--green` 框與字 | 填滿 `--green`、白字 |
| 拒絕、刪除、取消申請 | `btn btn-danger` | `--danger` 框與字 | 填滿 `--danger`、白字 |
| 已許願、已選取（表示狀態，不是再送一次） | `btn btn-wished` | 淡綠底、綠字 | 邊框改為 `--green`，不換成另一種按鈕 |

每顆按鈕都要有 hover。外框按鈕的 hover 一定是填滿，填滿色等於原本的框色。實心按鈕的 hover 只改深淺，不改用途。

- 尺寸沿用現在的 `.btn`：圓角 12px、內距約 `12px 16px`、字級 13px、字重 800。
- 主按鈕不要用海軍藍實心，也不要白字壓在琥珀上。
- 新畫面不要再用 `btn-secondary`。次要動作一律 `btn-outline`。
- `focus-visible` 用 3px `--navy` 外框、偏移 3px。
- 送出中停用按鈕，文字改成進行中，例如「送出中…」。
- 接受、拒絕、刪除都先開確認 modal，不能按一次就改狀態。

## 表單 modal

在現有頁面上直接填的表單（新增、編輯、確認送出）用 modal，不要為了幾個欄位另開一頁。多步驟引導維持獨立頁面。

每張 modal 都一樣：

- 左上角有 X，與「取消」相同：關閉、不送出。
- 底部固定兩顆按鈕：左邊「取消」或「返回」（`btn-outline`），右邊「確認」（`btn-primary`）。
- 刪除或拒絕的確認鈕改用 `btn-danger`，取消仍是外框。
- 不要再加第三顆底部按鈕。點 X、取消、確認以外的遮罩不關閉。
- 白底、圓角約 16px、細邊框，用現有色調。送出中停用確認鈕。

## 現況

行事曆（帶 `campus-calendar`）的主按鈕已經是琥珀底、深褐字。沒套這個 class 的 `.btn-primary` 仍是海軍藍底白字，新畫面不要複製那組。`btn-accept`、`btn-danger`、`--danger` 與上述 modal 還沒進共用 CSS。
