# NPC 圖片的顯示位置

## 需求

- GM 遊戲房素材庫的 NPC 格子是 16:9，直式立繪只露得出一小段。固定從中間或頂端取景，都會有一部分圖片看不到臉，所以讓 GM 自己選要露出哪一段。
- 劇本編輯的 NPC 卡片，圖片下方有「調整顯示位置」；沒有圖片時不顯示。
- 按下後開啟視窗，在整張圖上拖曳 16:9 的金色框，也可以點框外的位置或用方向鍵。旁邊即時預覽素材庫和聊天室頭像。
- 直式圖上下移動，比 16:9 寬的圖左右移動；圖片幾乎就是 16:9 時會完整顯示，視窗說明不用調整。
- 「套用」寫進目前的編輯內容，和其他修改一樣要儲存草稿或發布才生效；「取消」和 Esc 不變更；「恢復預設」後套用會清除設定。
- 換圖片或移除圖片時，原本的位置一併清除。
- 不裁切原圖，也不影響場景上的立繪。

## 資料

- `ScriptNpcContent.imagePosition?: { x, y }`，兩個值都是 0–100，意思和 CSS 的 `object-position` 百分比相同。存在劇本的 `content` 裡，不改資料表。
- 沒有這個欄位時用預設位置 `50% 10%`，舊劇本不用重新儲存。
- 後端拒絕不是 0–100 數字的位置；匯出、匯入和分享劇本時保留位置。
- `GET /rooms/:roomCode/messages/speakers` 多回傳 `imagePosition`（沒設定是 `null`）；NPC 發言的訊息多帶 `speakerImagePosition`（沒設定就沒有這個欄位）。玩家只會拿到已經發言過的 NPC 的位置。
- GM 在遊戲中修改位置後，重新整理或 NPC 下次發言時更新。

## 驗證

- [x] 自動測試：`node --import tsx --test server/tests/npc-image-position.test.mjs client/tests/npcImagePosition.test.mts`
- [ ] Safari、Edge、Firefox 由具備環境的組員補驗。
