## 1. 資料表與共用型別

- [x] 1.1 先跟帳號組、房間大廳組確認後，依「資料表」改 `schema.prisma`：`User` 加 `role`、`suspendedAt` 和 `admin_logs` 的反向欄位，`Room` 加 `hiddenAt`、`hiddenReason`，新增 `AdminLog`，再請 Ling 執行 `npm run db:migrate -w server` 產生 migration；驗證：`npx prisma validate` 通過，migration 只新增欄位和資料表
- [x] 1.2 先在 DC 問過後，在 `shared/` 的 `Me` 加 `isAdmin`，新增 `AdminPage`、`AdminUser`、`AdminRoom`、`AdminLogEntry`（照 design.md「Implementation Contract」）；驗證：`npm run build -w shared` 通過 [after: 1.1]
- [x] 1.3 依「第一個管理員和測試帳號」在 `seed.ts` 加上 `takoyaki@gmail.com`（`role = admin`），並更新 `docs/testing/test-account.md`；驗證：重跑 seed 後這個帳號登入時 `/me` 回傳 `isAdmin: true`，`123456@gmail.com` 回傳 `false` [after: 1.2]

## 2. 帳號（帳號組的檔案，先問過再改）

- [x] 2.1 依「`/me` 回傳 `isAdmin`」和「停權：刪 session＋擋登入＋共用入口再檢查一次」修改 `auth/router.ts`、`currentUser.ts`；先在 `server/tests/` 寫會失敗的測試再實作；驗證：停權帳號用密碼、Google、Discord 都登入不了；`identifyUser` 和 `/me` 不接受停權帳號的 session；正常帳號不受影響 [after: 1.2]
- [x] 2.2 登入頁在密碼登入和 `?google=suspended`、`?discord=suspended` 時顯示「此帳號已被停權」；驗證：三種情況都顯示這句話，登入表單可以再用 [after: 2.1]

## 3. 房間（房間大廳組的檔案，先問過再改）

- [x] 3.1 依「下架＝替 GM 解散房間」把 `disband` 抽成 `endRoom(client, room)`；驗證：既有的解散房間、結束劇本測試全部通過 [after: 1.1]
- [x] 3.2 依「GM 進房時看到原因」修改加入房間和讀取房間；先寫測試；驗證：GM 和其他人加入已下架的房間，看到 spec Join refusals 表格裡各自的訊息；`state` 只有 GM 拿得到 `hiddenReason` [after: 1.1]
- [x] 3.3 等候室和遊戲房開啟已下架的房間時，顯示下架訊息和「返回首頁」；驗證：GM 看到原因，玩家看不到 [after: 3.2]

## 4. 管理後台後端

- [x] 4.1 新增 `server/src/admin/`：`requireAdmin` 和 `/api/v1/admin` 的路由，在 `index.ts` 加一行掛上；先寫測試；驗證：未登入 401、一般使用者 403、管理員 200；把 `role` 改回 `user` 後下一次請求就是 403 [after: 1.2]
- [x] 4.2 實作 `GET /users`、`POST /users/:id/suspend`、`POST /users/:id/unsuspend`；先寫測試；驗證：搜尋不分大小寫、不列已刪除帳號；最後活動取最新的 session；停權後原本的 session 失效；design.md「失敗模式」的每一種 409、400 都有測試 [after: 2.1, 4.1]
- [x] 4.3 實作 `GET /rooms`、`POST /rooms/:roomCode/hide`；先寫測試；驗證：spec 的 last activity 範例結果一致；下架後房間是 `ended`、角色不再是使用中、劇本狀態和 GM 解散時一樣；已結束或已下架的房間回 409 [after: 3.1, 4.1]
- [x] 4.4 實作 `GET /logs`，並確認三種動作都在同一個 transaction 寫入 `admin_logs`；驗證：寫入紀錄失敗時動作不生效；紀錄新到舊；帳號刪除後仍顯示當時的 Email [after: 4.2, 4.3]

## 5. 管理後台前端

- [x] 5.1 在 `client/src/data/admin.ts` 新增後台的讀取和操作函式，用 `readData`，假資料放 `mock.ts`；驗證：`VITE_DATA_SOURCE=mock` 時三個列表都有資料 [after: 1.2]
- [x] 5.2 新增 `/admin` 路由與頁面（三個分頁、分頁控制、讀取失敗訊息），不是管理員時顯示找不到頁面；頭像選單加「管理後台」；驗證：管理員和一般帳號各走一次 spec 的 Admin console page 和 Log out 情境 [after: 5.1]
- [x] 5.3 新增原因確認視窗，接上停權、解除停權、下架；驗證：原因空白時「確定」不能按；失敗時視窗不關閉並顯示錯誤；成功後列表重新讀取 [after: 5.2]

## 6. 串接與文件

- [ ] 6.1 用 `VITE_DATA_SOURCE=api` 和三個帳號（管理員、GM、玩家）走一次：停權玩家後玩家的分頁變成未登入、再登入被擋；解除後可以登入；把一間房間的最後活動改到 31 天前，勾選篩選後下架，GM 和玩家進房各自看到對的訊息；操作紀錄有三筆；驗證：1280×720 與窄螢幕沒有橫向捲動；Chrome 測過、Safari 待驗證 [after: 2.2, 3.3, 4.4, 5.3]
- [x] 6.2 更新 `README.md` 或 `docs/testing/test-account.md`，寫明正式環境怎麼設定第一個管理員；驗證：照文件的 SQL 可以把一個帳號設成管理員 [after: 1.3]
- [x] 6.3 `npm run build` 和 `npm run lint` 都通過 [after: 6.1, 6.2]
