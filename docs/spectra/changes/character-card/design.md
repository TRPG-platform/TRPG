## Context

設計稿有兩版角色卡：Page 1 的 TV-8（5 個分頁：基本資料、能力值、技能、背景設定、備註）與 TV-9（我的角色卡列表），以及「角色數值板」頁的 8 個分頁完整版（遊戲畫面 0–7）。完整版的欄位、計算說明最細，且已含 HP／MP／SAN／LUCK 的 −/+ 調整，符合擲骰判定需要。docs/guidelines/trpg-web-development.md 第 2、4 節要求規則數值由規則模組在伺服器端計算、核心不認得規則名詞。

## Design Source

- 來源：Figma `x6ouzHCErrn0wFEuoL5nBD`
- 快照：docs/design/figma/frames/char_0-overview.png 至 char_7-log.png（編輯器 8 個分頁）、p1_TV-09.png（我的角色卡列表）、p1_TV-08.png（舊版編輯器，僅參考）
- 筆記本外觀素材：「角色數值板」頁的 01–14 圖層框在 Figma 裡是空的（2026-11-20 確認），全部內容合併在「15 書籤緞帶」（char_x_15_15書籤緞帶.png）。這張是第三種角色卡概念圖（3 個分頁：基本資料、技能、興趣；欄位：職業、年齡、性別、最後目擊、背景故事、別名），只當外觀參考，欄位以 8 分頁版為準。

| 項目 | 值 |
|---|---|
| 內頁紙色 | `#F6EDDC`、`#F1E5D4`、`#E6D3AE` |
| 封面皮革 | `#D9B98D`、`#B8956A`、`#8A6A47` |
| 文字深色 | `#40313B`、`#5D4752`、`#6B5560` |
| 側邊分頁與書籤 | 紫 `#755B8E`、`#5E4973` |
| 線框 | `#DCC9A6`、`#D8C4A0` |
| 字型 | 標題 Noto Serif TC 700；欄位 Noto Serif TC 400 14–18px；手寫數值 LXGW WenKai TC 17–26px；英文小標 Special Elite 14px |
| 畫面尺寸 | 1460×900（含右側直排分頁 54px） |
| 印章 | 「機密」「存檔」圓形印章，紫色線框（2026-11-27 起不使用「存檔」印章，見「按確定才存檔」） |

## Goals / Non-Goals

**Goals:**

- 8 個分頁完整編輯、伺服器端計算所有衍生數值、按確定才存檔並在離開前確認。
- 提供唯讀摘要給其他功能。
- 匯出角色卡成 PDF 或 Excel（#108）；匯入用的檔案格式另開規格。

**Non-Goals:**

- 擲骰與技能檢定（dice-and-checks 負責）；本規格只記錄「本次成功使用過」勾選。
- 幕間成長檢定的自動擲骰。
- 其他規則系統。

## Decisions

### 採用角色數值板 8 分頁版本

以「角色數值板」頁為準，TV-8 舊版不實作。理由：欄位最完整、已有計算說明，且 TV-8 的能力值區塊是空框。TV-9 的列表外觀沿用。

### 衍生數值由伺服器計算

前端只送原始輸入（屬性初始與調整、技能加點、目前 HP 等），伺服器依 percentile-rules 計算後回傳整張卡。前端不自己算再寫回，避免不一致與竄改。編輯中畫面可先顯示前端試算值，但以伺服器回傳為準。

### 規則資料表化

技能清單（名稱、分組、基礎值）、職業清單（職業特徵公式、本職技能、信用範圍）存成資料檔，而不是寫死在頁面裡。日後換規則或修正數值只改資料檔。

### ruleData 結構

`Character.ruleData` 存 `{ version: 1, attributes: { STR: { initial, adjustment }, ... }, status: { hp, mp, san, luck, injury, insanity, insanitySymptoms }, skills: [{ id, occupation, interest, growth, usedThisSession, customName? }], weapons: [...], belongings, specialItems, backstory: {...}, record: {...}, identity: {...} }`；衍生數值不存，讀取時計算後一併回傳。`version` 供日後欄位遷移。

### 按確定才存檔

2026-11-27 決定，取代原本的「自動存檔防抖 2 秒」與「存檔」印章。不自動存檔，只有按右上角「確定新增」（剛新增的角色）或「確定修改」（原有角色，先跳「確定修改？」）才存檔，存完回到調查員總覽。有未存修改時顯示「尚未儲存」；沒按確定就要離開編輯分頁時跳「確定離開？」，確定後放棄修改，剛新增還沒確定的角色則一併刪除。確認視窗一律用共用元件 ConfirmDialog（#43）。

理由：自動存檔讓使用者不確定修改是否已生效，也無法放棄改到一半的內容；改成明確按確定，並在離開前確認，避免誤存與誤丟。已知限制：關掉分頁或重新整理不會跳確認。

多分頁同時開同一張卡時，以最後送達的為準並在另一頁提示「角色卡已在別處更新」。

### 分兩階段交付

**第一階段（12/19 前完成）**：調查員、身分、數值、技能一、技能二。

**第二階段（12/24 之後）**：裝備、背景、紀錄。

2026-11-21 決定。理由：擲骰與理智檢定只需要數值與技能，而 12/19 前要完成九成。第一階段時，8 個側邊分頁都顯示，第二階段的 3 頁先顯示「即將推出」。

### 計算函式放在共用資料夾

percentile-rules 的計算（困難／極限值、HP／MP／SAN 上限、體格、傷害加成、移動力、技能點數與最終值）都是純函式，放在共用型別資料夾。前端在假資料階段用它顯示試算值，後端用同一份計算後存檔。伺服器回傳的值仍是最終依據（見「衍生數值由伺服器計算」）。這樣前端可以先做，不必等後端。

### 肖像存在伺服器本機

肖像上傳後存在 `server/uploads/portraits/`，檔名用隨機 UUID 加副檔名，不用使用者原本的檔名；資料庫只存網址 `/api/uploads/portraits/<檔名>`。網址放在 `/api` 底下，開發時 Vite 現有的 `/api` 轉發就讀得到，不用改設定。`server/uploads/` 不進 git。部署方式決定後（目前待討論）再看要不要改成雲端儲存；到時候只要換掉存檔與刪檔的函式，網址欄位不變。

上傳也照「按確定才存檔」：選圖時只在前端預覽，按確定存好整張卡後才呼叫上傳 API。

前端會先把圖縮到最長邊 480px。PNG、WebP 先切掉四周的透明空白（人物大小才會接近，貼齊場景底部時也不會浮空），再轉成 PNG 保留透明背景，之後才能當遊戲場景上的立繪；JPG 照舊轉成 JPEG。不轉成 WebP，因為 Safari 的 canvas 不支援。

## Implementation Contract

- **行為**：如兩份規格所述；所有 Example 表的數值由伺服器算出。
- **API**：`GET /api/v1/characters`（自己的，只回摘要欄位和 `inUseRoomCode`，回傳完整陣列、不分頁；搜尋和翻頁在前端做）、`POST /api/v1/characters`、`GET /api/v1/characters/:id`（依 Field visibility 回完整或摘要；完整卡附 `inUseRoomCode`）、`PUT /api/v1/characters/:id`（送整張卡的原始輸入和上次讀到的 `updatedAt`，回傳含衍生數值的完整卡）、`DELETE /api/v1/characters/:id`（使用中回 409 `character-in-use`）、`GET /api/v1/characters/:id/summary`。肖像：`PUT /api/v1/characters/:id/portrait`（multipart，欄位名 `portrait`，3 MB 以內的 JPEG／PNG／WebP，依檔案內容判斷格式，回傳完整卡）；移除肖像用 `PUT /api/v1/characters/:id` 送 `portraitUrl: null`。
- **失敗模式**：錯誤一律用後端共用格式 `{ error: { code, message, fields? } }`（`server/src/errors.ts` 的 `ApiError`）。超出範圍或點數超支回 400 `validation`，`fields` 寫是哪個欄位；讀取或修改別人的角色回 404 `not-found`（和不存在一樣，不透露有這個角色）；存檔時 updatedAt 和資料庫不一樣回 409 `conflict`，不附資料，前端重新讀取整張卡；角色使用中（被選在等待中或遊戲中的房間）時，從角色卡頁存檔、換肖像、刪除都回 409 `character-in-use`，遊戲房的數值修改（`PATCH /api/v1/rooms/:roomCode/members/:userId/stats`）照常存；肖像格式不對回 400、超過 3 MB 也回 400（`fields` 都是 `portrait`）；整張卡超過 1 MB 回 413 `payload-too-large`。
- **驗收**：percentile-rules 每個 Example 表寫成伺服器單元測試；8 個分頁手動比對 char_0 至 char_7 設計圖。
- **範圍內**：列表、8 分頁編輯器、刪除、摘要、規則計算與資料檔。
- **範圍外**：擲骰、成長檢定、立繪以外的圖片管理、其他規則。

## Risks / Trade-offs

- [規則數值或表格抄自規則書而違反授權] → 技能與職業清單只放名稱、數值與團隊自己寫的說明，不複製規則書段落；上線前重新評估（見 guidelines 第 2 節）。
- [8 個分頁工作量大] → 建議前後端各一人；分頁可依任務順序分批交付。
- [Build 與傷害加成的表格超出 204 時] → 第一階段只支援到 204，超出時回 400「數值超出支援範圍」。

## Open Questions

無。2026-11-21 已決定：

- 規則名稱照設計稿顯示（CoC 7e 等），但不複製規則書原文與表格。
- 調查員分頁就是角色列表。
- 採 8 分頁版、分兩階段；「15 書籤緞帶」只當外觀參考。

2026-11-27 已決定：拿掉自動存檔與「存檔」印章，改為按確定才存檔並在離開前確認（見「按確定才存檔」）。

2026-11-28 已決定：調查員總覽改為每頁 6 張拍立得（3 欄 × 2 列），先排左頁再排右頁，兩頁都滿才翻頁；名字寫在照片下方的本子上。


### 匯出 PDF 用瀏覽器列印（#108）

「匯出角色卡」按下後選格式：PDF（列印）或 Excel（.xlsx），Excel 的做法見下一節。匯出 PDF 不產生 PDF 檔，而是放上一張列印版角色卡、打開瀏覽器的列印視窗，使用者選「另存為 PDF」存檔，也可以直接印成紙本。

- 不用新增套件：直接產生 PDF 要用 jsPDF 之類的套件，依 AGENTS.md 要先在 DC 提出；瀏覽器內建的列印就能存成 PDF，中文字型也不用另外處理。
- 列印版角色卡（`CharacterPrintSheet`）平常不顯示，按下按鈕時才用 portal 放進 `<body>`；`@media print` 只印這張，其他畫面全部藏起來，所以列印時頁面看起來不變。
- 紙本要白底黑字，但 tokens.css 只有深色主題的顏色，所以列印版用 CSS 系統顏色 `Canvas`、`CanvasText`、`GrayText` 加上 `color-scheme: light`，不寫死色碼。
- PDF 預設檔名取自網頁標題，列印時暫時把 `document.title` 改成角色名稱，列印視窗關閉（`afterprint`）後改回來。
- 印的是已存檔的角色卡，衍生數值用共用的 `deriveSheet` 計算，和編輯器一樣。

### 匯出 Excel 自己產生 .xlsx（#108）

2026-12-04 決定加入 Excel 格式，而且不新增套件。

- .xlsx 是一個 zip，裡面放幾個 XML 檔。`client/src/features/characters/xlsx.ts` 自己組出這些 XML，再用「不壓縮」的方式打包成 zip（自己算 CRC32），約 250 行；exceljs、SheetJS 之類的套件依 AGENTS.md 要先在 DC 提出，而角色卡用不到它們的大部分功能。
- 只做用得到的部分：多張工作表、文字與數字儲存格、粗體標題、欄寬、凍結第一列、有換行的文字自動換行。文字直接寫在儲存格裡（inlineStr），不做共用字串表。
- 工作表內容在 `characterWorkbook.ts`，和列印版一樣用 `deriveSheet` 計算衍生數值；另外列出原始點數（屬性的初始與調整，技能的職業、興趣、成長），方便在試算表裡核對。
- 數字存成數字，使用者可以直接用公式計算。肖像不放進 Excel：要多處理圖片檔與繪圖物件，PDF 已經有肖像。
- 檔案在瀏覽器產生後直接下載（`URL.createObjectURL` 加 `<a download>`），不經過後端。
- 之後如果需要更多格式（合併儲存格、框線、圖片），再考慮在 DC 提出改用套件。
