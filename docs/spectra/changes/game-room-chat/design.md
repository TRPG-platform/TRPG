## Context

聊天區位於遊戲房間畫面中間下方，上方是場景圖（game-room-gm-tools 負責）。即時連線沿用 room-lobby 的 room-realtime。docs/guidelines/trpg-web-development.md 第 6 節要求密語在伺服器端過濾、第 8 節要求防 XSS 與保存紀錄。

## Design Source

- 來源：Figma `x6ouzHCErrn0wFEuoL5nBD`，快照 docs/design/figma/frames/p1_TV-10.png（GM 視角）、p1_TV-11.png（玩家視角）

| 項目 | 值 |
|---|---|
| 分頁 | 選取：紫底 `#9972AD` 白字；未選：深底 `#211B23`、邊框 `#51405C` |
| 訊息列 | 頭像 40px 圓形；GM 標籤金色 `#E8D1A5`、PL 標籤紫色；名稱粗體 13px；內文 Noto Sans TC 12–13px |
| 輸入列 | 左側＋按鈕、輸入框背景 `#40313B` 圓角 4px、右側紫色送出按鈕（紙飛機圖示） |

## Goals / Non-Goals

**Goals:**

- 三個分頁、公開訊息、密語、編輯刪除、歷史訊息、公告分頁、圖片訊息。

**Non-Goals:**

- 圖片以外的檔案訊息、表情符號回應、訊息搜尋、匯出團錄（遊戲結束頁另開規格書）。

## Decisions

### ＋按鈕傳圖片、密語對象用下拉選單

**Supersedes**: game-room-chat / 輸入列左側＋按鈕開啟密語對象選擇

2026-11-21 決定：輸入列左側的＋按鈕用來傳圖片（只收 JPG／PNG／WebP、每張 ≤5MB），檔案沿用 game-room-gm-tools 的素材儲存方式。密語對象改成輸入框與送出鍵之間的「傳送給」下拉選單，預設「所有人」。圖片訊息可能延到 12/24 之後（待問卷 Q3-B），所以放在任務第 4 組。

2026-12-13 補充：圖片和訊息用同一個請求送出（`POST /api/v1/rooms/:roomCode/messages` 改用 multipart/form-data），不另外先上傳取得 imageId，避免留下沒送出的圖片。格式加收 GIF；訊息裡的縮圖最高 6rem，點擊在頁面上彈出放大；訊息選單只有「編輯」和「刪除」（文字和圖片一起刪除）；只刪除圖片時，滑鼠移到自己訊息的圖片上，按右上角的「刪除附件」（只有圖片沒有文字時，會整則刪除）。刪除訊息和刪除附件都用確認視窗並附上訊息預覽。

### 密語在伺服器端過濾

伺服器廣播訊息時逐一檢查接收者是否可見，不可見者完全不送。前端不負責隱藏。

### GM 看得到所有密語

TRPG 慣例中 GM 需要掌握玩家間的私下交流，所以玩家互相密語時 GM 也看得到，並在密語標籤上標示。

### 訊息只存純文字

伺服器只存原始文字，前端一律以純文字顯示，不轉 HTML、不支援 Markdown，避免 XSS。

### 刪除用軟刪除

刪除只把 `deleted` 設為 true 並清空內文，保留時間與發送者，讓遊玩紀錄的順序不亂。

### 發言立繪由伺服器判斷同場景

- 主要頻道的 `message.created` 另外帶 `isSameScene`，依每位接收者各自計算（`scene-state.ts` 的 `locate()`）。只回答是或不是：玩家不能知道別人在哪個場景，所以不能交給前端比對。
- 場外、私訊、線索，以及編輯、刪除的通知沒有這個欄位。
- 讀不到場景時當作不同場景，不影響訊息送達。
- NPC 圖片用 `GET /messages/:messageId/speaker-image` 讀取，權限和聊天附圖一樣。劇本圖片平常只有上傳的 GM 讀得到；綁在訊息上，就只會開放已經發言過的 NPC。
- 進房間或重新整理時，`GET /scene` 的 `speakers` 帶上自己所在場景最後發言的一位 NPC 和兩位玩家。歷史訊息沒有保存發言當下的場景，所以由伺服器在發言時記下（`scene-speakers.ts`），每個場景分開記。NPC 和玩家分開計算，GM 連續換 NPC 發言時才不會把玩家擠掉。
- 換場景和重新連線時也用同一份 `speakers` 更新立繪：換場景就整組換成新場景的人；同一個場景只補上漏掉的人，原本的人位置不變。斷線期間的即時通知不會補送，所以聊天每次連上都重新讀一次場景。
- 發言者只記在記憶體，不改資料表。伺服器重開後清空，等下一次發言才會再出現。

## Implementation Contract

- **行為**：如規格所述。
- **API／事件**：`GET /api/rooms/:id/messages?before=<messageId>&limit=50`；即時請求 `message.send { body, recipientId?, imageId? }`（圖片先以 `POST /api/rooms/:id/chat-images` 上傳取得 imageId）、`message.edit { id, body }`、`message.delete { id }`；廣播 `message.created`、`message.updated`、`message.deleted`（依可見性逐人送出）。
- **失敗模式**：超過 1000 字、空白、不允許的密語、編輯別人或擲骰訊息 → 錯誤事件 `{ type: "error", code }`，畫面保留輸入。連不上伺服器時顯示「無法連線至伺服器，請檢查網路後再試。」；重新送出、編輯或刪除時先清掉上一次的錯誤訊息。
- **驗收**：三個瀏覽器（GM、兩位玩家）手動走過每個情境；後端測試密語可見性矩陣與 message input 範例表。
- **範圍內**：聊天區元件、訊息 API 與事件、密語過濾、公告分頁、圖片訊息。
- **範圍外**：擲骰訊息的產生（dice-and-checks）、場景圖、團錄匯出。

## Risks / Trade-offs

- [訊息量大時資料庫成長] → 只分頁讀取，每次 50 筆。
- [洗版] → 每人每秒最多 3 則，超過回錯誤「發言太快了」。

## Open Questions

- 待問卷 Q3-B：聊天傳圖片是否延到 12/24 之後。
- 2026-11-21 已決定：＋按鈕傳圖片；GM 看得到玩家間密語。


