## 1. 前端票（先用假資料）

- [ ] 1.1 照 p1_TV-11.png 做 Chat tabs 與訊息列表：三個分頁、未讀點、GM／PL 標籤、依「訊息只存純文字」以純文字顯示、Enter 送出與 Shift+Enter 換行（Send public messages 的畫面）；驗證：假資料下比對設計圖，送出 `<b>hi</b>` 顯示為原字
- [ ] 1.2 做 Whisper messages 的畫面：輸入框與送出鍵之間的「傳送給」下拉選單（預設所有人）、密語標籤，選項依房間設定顯示；驗證：假資料下切換房間設定，選單選項跟著改變 [after: 1.1]
- [ ] 1.3 做 Edit and delete messages 的畫面（訊息選單、（已編輯）、此訊息已刪除、擲骰訊息沒有編輯選項）與 Message history 往上捲動載入更早訊息；驗證：假資料 120 則時往上捲兩次看到全部 [after: 1.1]
- [ ] 1.4 做 GM announcement tab：顯示公告與更新時間，GM 可在遊戲中編輯；驗證：假資料下 GM 視角可編輯、玩家視角唯讀 [after: 1.1]

## 2. 後端票

- [ ] 2.1 建立訊息資料表，實作 `message.send`（1–1000 字、去頭尾空白、每人每秒最多 3 則）與 `message.created` 廣播；驗證：測試 message input 範例表三列與發言過快被拒
- [ ] 2.2 依「密語在伺服器端過濾」與「GM 看得到所有密語」實作密語權限與逐人廣播；驗證：測試四種組合（玩家→GM、GM→玩家、玩家→玩家各在設定開／關時），並確認不可見者收不到事件 [after: 2.1]
- [ ] 2.3 依「刪除用軟刪除」實作 `message.edit`、`message.delete`：只能改自己的、GM 可刪任何、擲骰訊息不可編輯；驗證：測試偽造編輯別人訊息與擲骰訊息都被拒 [after: 2.1]
- [ ] 2.4 實作 `GET /api/rooms/:id/messages`（每次 50 筆、依可見性過濾）；驗證：測試 120 則訊息分三次讀完，且玩家讀不到不可見的密語 [after: 2.2]

## 3. 串接票

- [ ] 3.1 聊天區改接即時事件與歷史訊息 API；驗證：三個瀏覽器（GM、兩位玩家）手動走過 Message reaches everyone、Whisper visibility、Edit own message、Reload keeps history [after: 1.2, 1.3, 2.3, 2.4]
- [ ] 3.2 GM公告分頁改接 room-lobby 的公告事件；驗證：兩個瀏覽器手動走過 Update during play 情境 [after: 1.4, 3.1]

## 4. 延後候選（待問卷 Q3-B，若延後就在 12/24 之後做）

- [ ] 4.1 依「＋按鈕傳圖片、密語對象用下拉選單」做 Image messages（前後端）：＋按鈕選圖、上傳、訊息內顯示縮圖、點擊放大、密語可帶圖；驗證：手動走過 Send an image 與 Rejected image 情境 [after: 3.1]

## 5. 發言時在場景上顯示立繪（#213）

- [x] 5.1 後端：依「發言立繪由伺服器判斷同場景」在 `message.created` 帶上 `isSameScene`，並新增 `GET /messages/:messageId/speaker-image`（Portraits only in the same scene、NPC portrait access）；驗證：`node --import tsx --test server/tests/speaker-portrait.test.mjs`
- [x] 5.2 前端：在場景圖上顯示最後發言者的立繪（NPC 一位、玩家兩位，分開計算）、換場景時不留下上一個場景的人、沒有立繪時顯示剪影和名字（Speaker portraits on the scene）；驗證：三個瀏覽器（GM、兩位玩家）走過 #213 的驗收項目 [after: 5.1]
- [x] 5.3 進房間或重新整理時補上同場景最後的發言者（Speaker portraits on the scene 的 Entering late）；驗證：`node --import tsx --test server/tests/scene-speakers.test.mjs`，並用兩個瀏覽器先後進房 [after: 5.2]
- [x] 5.4 換場景時顯示新場景最後的發言者，重新連線時補上斷線期間的發言者（Speaker portraits on the scene 的 Moving between scenes、Reconnecting）；驗證：`npx tsx --test client/tests/speakers.test.mts`，並用兩個瀏覽器換場景、斷線重連 [after: 5.3]
- [x] 5.5 組員回饋（2026-12-18）：有圖片的立繪下面也顯示名字（NPC 名稱、玩家的角色名），和剪影一樣（Speaker portraits on the scene 的 Names under portraits）；驗證：本機讓 GM 用有圖片的 NPC 發言，看名字是否出現 [after: 5.2]
- [x] 5.6 玩家去別的場景後拿掉他的立繪；NPC 圖片只下載一次、讀取失敗自動重試（Speaker portraits on the scene 的 Player leaves the scene、NPC portrait access）；驗證：`node --import tsx --test server/tests/scene-speakers.test.mjs client/tests/speakers.test.mts client/tests/npcImages.test.mts` [after: 5.4]
- [x] 5.6 正式站回饋（2026-12-24）：聊天列表的 NPC 發言也顯示 NPC 圖片當頭像，沒有圖片時維持空白圓圈（Send public messages 的 NPC avatar in the message list）；驗證：`npx tsx --test client/tests/speakers.test.mts`，並用 GM 和玩家兩個帳號看聊天列表 [after: 5.1]

## 6. 未讀私訊提示

- [x] 6.1 GM 和玩家收到私訊、又沒有開著對方的分頁時，分頁邊框柔和閃爍，點開後停止（Unread chat tabs）；驗證：`npx tsx --test client/tests/unreadWhispers.test.mts`，並用 GM 和玩家兩個帳號互傳私訊
- [x] 6.2 主要、場外、線索分頁有未讀訊息時也一樣閃爍（Unread chat tabs）；驗證：`npx tsx --test client/tests/unreadWhispers.test.mts`，並用 GM 和玩家兩個帳號在各分頁互傳訊息 [after: 6.1]

## 7. NPC 頭像的顯示位置

- [x] 7.1 NPC 發言的頭像依 GM 在劇本編輯選的位置顯示，沒選過時用預設位置（Send public messages 的 Chosen part of the NPC image；規則見 `script-scene-npc-management/npc-image-position.md`）；驗證：`node --import tsx --test server/tests/npc-image-position.test.mjs`，並用 GM 和玩家兩個帳號看聊天列表
