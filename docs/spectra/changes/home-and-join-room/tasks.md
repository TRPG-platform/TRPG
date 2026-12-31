## 1. 前端票（先用假資料）

- [ ] 1.1 照 p1_TV-02.png 做首頁的 Hero and entry buttons：標語、副標、建立房間、搜尋團務；依「搜尋團務先導向加入房間頁」設定導向，未登入先導向登入頁；驗證：手動測試已登入與未登入各點兩顆按鈕
- [ ] 1.2 用假資料做 Upcoming recruiting games 卡片列：不限張數、橫向捲動、排序選單（遊玩時間／房間建立時間）、沒有資料時顯示提示與建立房間按鈕，點卡片走加入流程；驗證：比對 p1_TV-02.png，假資料放 7 個房間時全部顯示並可向右捲動，切換排序時順序符合規格兩個 Example，清空假資料時出現提示 [after: 1.1]
- [ ] 1.3 照 p1_TV-03.png 用假資料做加入房間頁的 Join by room code：輸入自動轉大寫、未滿 6 碼按鈕停用、拒絕時保留房號並顯示四種訊息；驗證：手動走過規格三個情境與拒絕原因表
- [ ] 1.4 做 Join by invite link 路由 `/join/<roomCode>`，未登入先登入後自動加入；驗證：假資料下登出狀態開 `/join/A7F3K9`，登入後直接進到房間 [after: 1.3]

## 2. 後端票

- [ ] 2.1 實作 `GET /api/rooms/recruiting`，依「近期開團只顯示公開房間」篩選（公開、waiting、開團時間在未來），依 `sort` 參數排序（`scheduled` 開團時間由近到遠、`created` 建立時間由新到舊）、不限筆數、回傳 `createdAt`；驗證：單元測試用規格 sort order 與 creation order 兩個範例，回傳順序分別為 霧都。追跡。、洋詭異人館、失落的文明 與 失落的文明、洋詭異人館、霧都。追跡。
- [ ] 2.2 實作 `POST /api/rooms/join`，依「加入在伺服器端檢查」處理 Join refusals 與 Rejoin an already joined room：同一交易內檢查並新增成員；驗證：單元測試涵蓋拒絕原因表四列、重複加入不新增成員、兩個請求同時搶最後一席只有一個成功

## 3. 串接票

- [ ] 3.1 首頁近期開團改接 `GET /api/rooms/recruiting`；驗證：`VITE_DATA_SOURCE=api` 時卡片來自後端，後端沒有房間時顯示提示 [after: 1.2, 2.1]
- [ ] 3.2 加入房間頁與邀請連結改接 `POST /api/rooms/join`，成功後依回傳導向大廳或遊戲房間；驗證：`VITE_DATA_SOURCE=api` 時手動走過拒絕原因表與重複加入情境 [after: 1.4, 2.2]

## 4. 近期開團改列我能回去的房間（2026-12-14）

- [x] 4.1 後端新增 `GET /api/v1/rooms/mine`：跑團中、我是 GM 或玩家，依 `sort` 排序，回傳卡片欄位與 `role`；驗證：單元測試未登入 401、查詢只帶目前使用者、`sort=created` 用建立時間排序
- [x] 4.2 首頁近期開團改接 `GET /api/v1/rooms/mine`，卡片顯示 GM／PL 與「跑團中」，點卡片進遊戲房；驗證：假資料下排序符合規格兩個 Example、等待中與已結束房間不出現 [after: 4.1]

## 5. 近期開團加入等待中的房間（2026-12-15）

- [x] 5.1 `GET /api/v1/rooms/mine` 加入等待中的房間並回傳 `status`；首頁卡片顯示「等待中」或「跑團中」，等待中的卡片進大廳；驗證：`myPlayingRooms.test.mts`、`room-api.test.mjs`

## 6. 近期開團顯示開團時間（2026-12-31）

- [x] 6.1 卡片顯示系統記錄的開團時間，不是今年的加上年份（Upcoming recruiting games 的 Two rooms with the same script）；驗證：`npx tsx --test client/tests/openedAt.test.mts`，並用同一本劇本開兩團看首頁
