## 1. 後端

- [x] 1.1 先在 DC 問過負責的人並取得同意後，在 `shared/` 新增 `SessionLog` 相關型別（照 design.md「Implementation Contract」）；驗證：`npm run build -w shared` 通過
- [x] 1.2 依「權限沿用現有規則」「名字由後端決定」「依時間混排」實作 `GET /api/v1/rooms/:roomCode/session-log`，並在 `router.ts` 加一行掛路由；先在 `server/tests/` 寫會失敗的測試再實作；驗證：權限表格的每一格、已刪除的訊息、`include` 省略與不認得的值、非成員 403、房間結束後仍可讀取，測試全部通過 [after: 1.1]

## 2. 前端

- [x] 2.1 在 `client/src/data/` 新增團錄讀取函式，用 `readData`，假資料放 `mock.ts`；驗證：`VITE_DATA_SOURCE=mock` 時有回傳，內容包含每一種紀錄 [after: 1.1]
- [x] 2.2 依「HTML 檔可以獨立開啟，而且不能執行程式」寫產生 HTML 和檔名的純函式；驗證：含 `<script>` 和引號的訊息、名稱、劇本名稱、備忘錄都顯示成文字；spec 的檔名範例結果一致；沒有紀錄時顯示「還沒有任何紀錄。」；斷網時打開檔案顯示正常 [after: 1.1]
- [x] 2.3 新增匯出視窗，並依「三個入口共用一個匯出視窗」放到遊戲房右欄、「確定結束劇本？」視窗、「房間已結束。」畫面；驗證：三個入口都能下載；GM 看得到暗骰提醒、玩家看不到；從結束視窗匯出後房間仍在跑團中 [after: 2.1, 2.2]

## 3. 串接與文件

- [x] 3.1 用 `VITE_DATA_SOURCE=api` 和三個帳號（GM、玩家 A、玩家 B）走一次：互相私訊、各擲一次暗骰，再各自匯出；驗證：三份團錄符合 spec 的 Session log privacy；匯出失敗時視窗顯示錯誤且沒有下載檔案；1280×720 與窄螢幕沒有橫向捲動；Chrome 測過、Safari 待驗證 [after: 1.2, 2.3]
- [x] 3.2 修改 `docs/guidelines/trpg-web-development.md` 第 8 節，把「GM 匯出可以包含全部內容」改成「GM 也不能匯出別人之間的私訊」；驗證：和 session-log-export 的 Session log privacy 一致
- [x] 3.3 `npm run build` 和 `npm run lint` 都通過 [after: 3.1, 3.2]

## 4. 入口調整（2026-12-17，取代 2.3 的結束視窗和「房間已結束。」入口）

- [x] 4.1 「確定結束劇本？」視窗拿掉匯出；結束頁拿掉導覽列，加上「返回首頁」「匯出團錄」；驗證：GM 和玩家結束後都能在結束頁下載，重新整理後仍可下載；直接輸入 `/game-end` 只有「返回首頁」；1316×730 與 375×667 沒有橫向捲動；Chrome 測過、Safari 待驗證
