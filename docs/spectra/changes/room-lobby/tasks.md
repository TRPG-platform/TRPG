## 1. 前端票（先用假資料）

- [ ] 1.1 依「建立房間用彈出視窗」做 Create a room 的彈出視窗：選劇本、人數上限、開團時間、公開與否，沒有劇本時顯示提示；驗證：假資料下建立房間後進到大廳，沒有劇本的帳號看到「你還沒有劇本」
- [ ] 1.2 依「以 TV-5／TV-6 為準」做 Lobby overview 與 Room code and invite link：劇本資訊（含預計時長）、成員列表（標籤、在線、已準備）、底部已準備數、房號與邀請連結複製；驗證：比對 p1_TV-05.png、p1_TV-06.png，Ready count 情境數字正確
- [ ] 1.3 做 Choose a character for this game 與 Ready state 的畫面：角色庫／我的角色分頁、建立新角色、準備按鈕停用規則、換角色重置準備；驗證：假資料下手動走過四個情境 [after: 1.2]
- [ ] 1.4 做 GM game settings（規則下拉選單 CoC 7e／6e／5e、四個開關）與 GM announcement 編輯畫面；驗證：比對 p1_TV-06.png，玩家視角看不到設定面板 [after: 1.2]
- [ ] 1.5 做 Start the game 與 Leave the lobby 的畫面：開始跑團按鈕條件、預覽／編輯劇本／素材管理導向、玩家離開、GM 解散房間確認；驗證：假資料下手動走過四個情境 [after: 1.3, 1.4]

## 2. 後端票

- [ ] 2.1 依「先試做即時連線」做最小 Socket.IO 範例：兩個瀏覽器在同一個房間互傳一則訊息，並把做法寫成給組員的筆記；驗證：兩個瀏覽器手動測試，A 送出後 B 在 2 秒內收到
- [ ] 2.2 依「Socket.IO 一房一頻道」做 Room-scoped live connection：握手驗證登入與成員身分、事件只送同房；驗證：測試非成員連線被拒、A 房事件不會送到 B 房 [after: 2.1]
- [ ] 2.3 依「房間狀態版本號」做 Server-authoritative state with versions 與 `GET /api/rooms/:id/state`；驗證：測試版本號每次 +1、玩家改 GM 設定被拒且版本不變 [after: 2.2]
- [ ] 2.4 依「離線判定延遲 10 秒」做 Online presence and reconnection 的伺服器端：斷線 10 秒後才廣播離線；驗證：測試斷線 5 秒重連不廣播離線、10 秒後廣播 [after: 2.3]
- [ ] 2.5 做房間 API：`POST /api/rooms`（唯一房號、建立者為 GM）、`POST /api/rooms/:id/leave`、`POST /api/rooms/:id/disband`；驗證：API 測試房號不重複、離開會釋出名額、解散後狀態為 ended

## 3. 串接票

- [ ] 3.1 建立房間與大廳改接 API 與即時事件（成員加入離開、在線狀態），前端跳號時自動補完整狀態、斷線顯示「重新連線中…」；驗證：兩個瀏覽器手動測試加入、離開、斷網 10 秒 [after: 1.2, 2.4, 2.5]
- [ ] 3.2 選角色、準備、設定、公告、開始跑團、離開與解散改接即時事件；驗證：三個瀏覽器手動走過 Ready state、GM announcement、Start the game、Leave the lobby 的情境 [after: 1.5, 3.1]

## 5. 遊戲房離開視窗與劇本遊玩狀態（2026-12-14）

- [x] 5.1 遊戲房「返回首頁」改開離開視窗：所有人有暫時離開、取消；GM 另有結束劇本，按下後再確認一次才結束房間；驗證：手動測試 GM 與玩家各走一次
- [x] 5.2 開始跑團時把劇本標成進行中；GM 結束跑團中的房間、且沒有其他跑團中的房間用同一本劇本時，標成已完成；驗證：PostgreSQL 整合測試兩間房共用劇本的情境

## 6. 測試站回饋：準備後鎖定角色（2026-12-14）

- [x] 6.1 依 Ready state「已準備時不能換角色」：前端停用角色庫與建立新角色並提示，後端回 409 `ready-locked`；驗證：`room-api-live.test.mjs` 準備後換角色被拒、取消準備後可換

## 7. 測試站回饋：斷線重連（2026-12-15）

- [x] 7.1 依 Online presence and reconnection：重連後重新載入目前聊天頻道與私訊對象；斷線期間房間已結束時顯示結束狀態；驗證：`client/tests/roomReconnect.test.mts` 模擬斷線後重連與重連被拒

## 8. 玩家中途退出跑團（2026-12-15）

- [x] 8.1 依 Leave the game room：玩家離開視窗加入「退出跑團」並再確認一次，後端允許跑團中的玩家離開；退出者的訊息與擲骰保留原本名稱；驗證：`room-api.test.mjs`、`departedMembers.test.mts`

## 9. GM 踢除玩家（2026-12-15）

- [x] 9.1 依 Remove a player：大廳玩家列右上角的 ✕、確認視窗、`DELETE /api/v1/rooms/:roomCode/members/:userId`，被踢的人回首頁並看到提示；驗證：`room-api.test.mjs`、`realtime.test.mjs`

## 10. 等待大廳暫時離開（2026-12-15）

- [x] 10.1 依 Leave the lobby：「離開房間」加入「暫時離開」，玩家的「退出房間」和 GM 的「解散房間」要再確認一次；驗證：臨時資料庫加兩個帳號，暫時離開後從首頁卡片回到大廳

## 11. 測試站回饋：場景管理打開房間的劇本（2026-12-16）

- [x] 11.1 依 Start the game：「場景管理」原本連到建立新劇本的空白頁，改為打開房間劇本的編輯頁並直接選「場景設定」，還沒選劇本時停用；驗證：本機手動測試兩個按鈕、儲存與取消都回到大廳

## 12. 組員回報：退出玩家的立繪名字、技能清單重複 key（2026-12-18）

- [x] 12.1 依 Leave the game room 的 Portrait of a player who quit：場景立繪找不到成員時，也查中途退出的玩家，顯示剪影和玩家暱稱，不再顯示「已刪除的使用者」；驗證：`client/tests/departedMembers.test.mts`，並在本機讓玩家發言後退出跑團，看 GM 畫面
- [x] 12.2 遊戲房角色卡的技能清單改用「順序＋名稱」當 key，同名技能（其他、美術工藝等）不再出現重複 key 警告，畫面不變；驗證：本機開角色卡，console 沒有 key 警告

## 13. 遊戲房即時連線效能（#259，2026-12-18）

- [x] 13.1 依 Room-scoped live connection：同一頁的房間狀態、聊天、擲骰共用一條連線（`client/src/data/roomSocket.ts`）；驗證：`client/tests/roomSocket.test.mts` 三處只開一條、最後一個離開才斷線
- [x] 13.2 依 Room-scoped live connection：推送前一次查完全部連線的登入、房間、成員（`currentUser.ts` 的 `identifyUsers`、`scene-state.ts` 的 `locateBackgrounds`），不再每條連線各查；驗證：`realtime.test.mjs` 擲骰推送固定 3 次查詢、主要頻道訊息固定 5 次，暗骰、私訊、同場景、被移出、登出照樣過濾；本機 5 人房擲 50 次從 2,255 次查詢降到 156 次
- [x] 13.3 依 Online presence and reconnection：聊天和擲骰收到推送直接顯示，只在進房與重新連上時整批讀取；驗證：`roomSocket.test.mts` 的 insertMessage、mergeRoomDice，本機多人手動測試
- [x] 13.4 依 Online presence and reconnection：瀏覽器回報網路恢復，或分頁隱藏 5 秒以上再切回時，補抓房間狀態、目前聊天分頁與擲骰紀錄，避免推送遺失卻沒有斷線時一直缺訊息；驗證：`roomSocket.test.mts` 網路恢復、切回分頁才補抓，短暫切換與沒連上時不補抓
