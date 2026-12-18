## Context

現況：

- `users` 沒有身分欄位，所有帳號權限都一樣。`docs/testing/test-account.md` 已經有管理員測試帳號 `takoyaki@gmail.com`（#137），但 `server/prisma/seed.ts` 沒有建這個帳號，文件也寫「網站還沒有管理員身分」。
- 後端認使用者只有一個入口：`currentUser.ts` 的 `identifyUser`，HTTP（`resolveCurrentUser`）和 Socket.IO（`realtime/socket.ts`）都用它，裡面已經排除刪除的帳號（`user: { deletedAt: null }`）。
- 登入有三種：密碼（`POST /api/v1/auth/login`）、Google、Discord，都在 `auth/router.ts` 用 `createSession` 建 session。忘記密碼不會直接登入。
- 網站沒有公開房間列表：首頁「近期開團」只列自己是 GM 或玩家的房間（`GET /api/v1/rooms/mine`），加入房間只能用房號或邀請連結。後端的 `/rooms/recruiting` 前端已經沒有呼叫。
- GM 解散房間（`POST /api/v1/rooms/:roomCode/disband`）會把房間改成 `ended`、更新劇本狀態，再用 `publishRoomChange` 通知房間裡的人。房間結束後，角色就不再是使用中，房間也不會出現在「近期開團」。
- 劇本全部只有擁有者看得到，沒有分享或公開功能。

2026-12-18 Ling 決定：

- 第一版只做使用者停權、房間下架、操作紀錄；劇本下架拿掉。
- 使用者列表顯示「最後活動」，用 `sessions.last_seen_at` 推算，不加欄位。
- 停權只有永久與解除，沒有期限。
- 所有 `role = admin` 的帳號權限都一樣。
- 下架的目的是清掉太久沒有活動的房間。「下架」和「強制結束」合成一個「下架」：效果是結束房間並記錄原因。由管理員自己判斷，列表提供「超過 30 天沒有活動」的篩選。
- 房間被下架要通知 GM：`rooms` 加 `hidden_reason`，GM 進房時顯示原因，不寄 Email。
- API 一律放在 `/api/v1/admin/*`，房間用 `:roomCode`。
- 管理後台由 Ling 負責。

## Design Source

管理後台沒有設計稿。版面沿用帳號設定頁的卡片樣式、`ConfirmDialog.css` 的視窗樣式和 `tokens.css` 的變數，不新增顏色。

## Goals / Non-Goals

**Goals:**

- 管理員可以讓亂來的人立刻登出，而且不能再登入。
- 管理員可以找出太久沒有活動的房間並結束它，讓裡面的角色恢復可用。
- 每一次停權、解除停權、下架都留下紀錄：誰、什麼時候、對誰、原因。

**Non-Goals:**

- 劇本下架、檢舉、上傳圖片管理、全站公告、數據總覽。
- 在網站上把別人設為管理員（第一版用 seed 或直接改資料庫）。
- 有期限的停權、自動清理房間（排程）。
- 真的刪除房間資料（照 AGENTS.md 12.4 一律軟刪除；下架只是結束房間）。
- 管理員查看角色卡內容、聊天、私訊、贊助金額、別人的密碼。
- 寄 Email 或站內通知。
- 進後台前再輸入一次密碼、縮短管理員的登入期限、兩步驟驗證。

## Decisions

### 資料表

| 資料表 | 加的欄位 | 段落負責 |
|---|---|---|
| `users` | `role`（Prisma enum `UserRole`：`user`／`admin`，預設 `user`）、`suspended_at`（停權時間，`NULL` 代表正常） | 帳號 |
| `rooms` | `hidden_at`（下架時間）、`hidden_reason`（下架原因） | 房間大廳 |
| `admin_logs`（新表） | `id`（自動編號）、`admin_id`、`action`（enum `AdminAction`：`suspend_user`、`unsuspend_user`、`hide_room`）、`target_id`、`target_label`、`reason`、`created_at` | 管理後台 |

- `admin_logs` 是紀錄類，主鍵照 12.3 用自動編號。
- `target_id` 存使用者或房間的 UUID；`target_label` 存當下的 Email 或房號，之後對方改名或刪除帳號，紀錄仍看得懂。動作已經表示對象是使用者還是房間，所以不另外存對象類型。
- `admin_id` 連到 `users`，`onDelete: Restrict`。要在 `User` 加反向欄位，先問帳號組。`target_id` 不加外鍵，因為它可能指向兩張表。
- 停權的人：`users.suspended_at` 有值。解除停權時設回 `NULL`。

### 管理員檢查放在後台自己的資料夾

`server/src/admin/requireAdmin.ts`：先用 `getCurrentUserId` 取得目前使用者，沒有登入回 401；再查 `users.role`，不是 `admin` 回 403。每次請求都查資料庫，所以把某人的 `role` 改回 `user` 會立刻生效。`/api/v1/admin` 底下的每一支 API 都經過它。

前端只看 `/me` 回傳的 `isAdmin` 決定要不要顯示入口；真正的權限一律由後端檢查。

### `/me` 回傳 `isAdmin`

`shared/` 的 `Me` 加 `isAdmin: boolean`（布林值照第 4 節用 is 開頭），`auth/router.ts` 的 `toMe` 由 `role === 'admin'` 算出來。不直接回傳 `role` 字串，前端不需要知道身分的種類。

### 停權：刪 session ＋擋登入＋共用入口再檢查一次

停權在同一個 transaction 裡做三件事：寫入 `suspended_at`、刪掉這個人所有的 `sessions`、寫一筆 `admin_logs`。

- 刪 session：這個人所有的裝置在下一次請求時都會變成未登入，不需要另外做「強制登出」。
- 擋登入：三種登入找到使用者後，`suspended_at` 有值就不建 session。
  - 密碼登入：回 403，code `account-suspended`，訊息「此帳號已被停權」。這個檢查放在比對密碼之後，避免別人用這個訊息試出某個 Email 被停權。
  - Google、Discord：`findOrCreateSocialUser` 回傳 `{ error: 'suspended' }`，轉回 `/login?google=suspended`（Discord 同理），登入頁顯示「此帳號已被停權」。
- 共用入口再檢查：`identifyUser` 和 `/me` 的條件加上 `suspendedAt: null`。如果登入和停權剛好同時發生、session 在停權之後才建立，也不會被當成登入中。Socket.IO 每次收到事件都會重新認人，所以已經連線的分頁也會失效。

管理員不能停權自己，也不能停權其他管理員（回 409）；要撤銷管理員，直接改資料庫的 `role`。已刪除的帳號不出現在搜尋結果，也不能停權。

### 最後活動時間

- 使用者：這個人所有 `sessions` 中最新的 `last_seen_at`。登出或登入過期後 session 會被刪掉，查不到時回 `null`，畫面顯示「—」。
- 房間：取這幾個時間中最晚的一個：房間建立時間、最新一則訊息、最新一次擲骰、最新加入的成員。訊息和擲骰用 Prisma `groupBy` 取每間房間的最大值，不用原始 SQL，避免資料庫時區設定讓時間差 8 小時。

房間列表只列 `waiting`、`playing`、沒有下架、沒有刪除的房間，數量不多，所以在記憶體裡算完再篩選、排序、分頁。之後房間多到太慢時，再改成存一個 `last_activity_at` 欄位。

### 下架＝替 GM 解散房間

請房間大廳組把 `disband` 的內容抽成 `endRoom(client, room)`，GM 解散和管理員下架共用：房間改成 `ended`、`version` 加一，跑團中的房間把劇本標成已完成（另一間房間還在用時不改）。管理員下架在同一個 transaction 裡另外寫入 `hidden_at`、`hidden_reason` 和 `admin_logs`，然後用 `publishRoomChange` 通知房間裡的人。

房間裡如果還有人，他們會和 GM 解散時一樣被帶到遊玩結束頁，可以匯出團錄。下架的目的是清理太久沒人玩的房間，所以這種情況很少，不另外處理。

已經結束的房間不能下架（回 409），因為它本來就不會出現在首頁，也不會讓角色維持使用中。

### GM 進房時看到原因

- 加入房間（`POST /api/v1/rooms/:roomCode/join`）：房間已下架時回 409，code `room-hidden`。
  - 請求的人是 GM：訊息「這個房間已被管理員下架：<原因>」。
  - 其他人：訊息「這個房間已被管理員下架」，不顯示原因。
- 讀取房間（`GET /api/v1/rooms/:roomCode/state`）：房間已下架時，`room` 多帶 `hiddenAt`；請求的人是 GM 時，再帶 `hiddenReason`。前端用房間網址開啟已下架的房間時，等候室和遊戲房都不顯示遊戲畫面，改顯示同樣的訊息和「返回首頁」按鈕。

### 管理後台頁面

`/admin`，放在 `RequireAuth` 底下。不是管理員的人打開時顯示現有的找不到頁面，不透露有這個頁面。頁面不屬於任何導覽分類，所以導覽列沒有選取中的項目，返回鍵照 app-shell 的規則。

頁面上方三個分頁：使用者、房間、操作紀錄。

- 使用者：搜尋框（Email 或顯示名稱，不分大小寫，部分相符即可）＋列表，每頁 20 筆，依註冊時間新到舊排。欄位：顯示名稱、Email、註冊時間、最後活動、狀態（正常／已停權／管理員）、操作。
- 房間：「只看超過 30 天沒有活動」勾選框＋列表，每頁 20 筆，最後活動最舊的排最前面。欄位：房號、劇本名稱、GM、狀態（等待中／跑團中）、人數、建立時間、最後活動、操作。
- 操作紀錄：每頁 20 筆，新到舊。欄位：時間、管理員、動作、對象、原因。

停權、解除停權、下架都會先開一個確認視窗，裡面有必填的「原因」欄位（1–200 字，前後空白不算），按「確定」才送出。送出後重新讀取目前這一頁。

頭像選單在「帳號設定」和「登出」中間加「管理後台」，只有 `isAdmin` 為 true 才顯示。

### 第一個管理員和測試帳號

- 開發用：`seed.ts` 加上 `takoyaki@gmail.com`，`role = admin`，密碼和 `docs/testing/test-account.md` 一樣，並更新那份文件的說明。這個帳號只存在開發用的資料庫。
- 正式環境：照常註冊，再用 SQL `UPDATE users SET role = 'admin' WHERE email = '<信箱>';`。

## Implementation Contract

- **行為**：管理員從頭像選單進入 `/admin`，可以搜尋使用者並停權或解除停權、找出太久沒有活動的房間並下架、查看操作紀錄。每個動作都要填原因。
- **API**（都需要管理員，前綴 `/api/v1/admin`）：

  | 方法與路徑 | 說明 |
  |---|---|
  | `GET /users?q=&page=` | 搜尋使用者 |
  | `POST /users/:id/suspend` | 停權，body `{ reason }` |
  | `POST /users/:id/unsuspend` | 解除停權，body `{ reason }` |
  | `GET /rooms?inactive=30&page=` | 等待中和跑團中的房間；`inactive=30` 只列超過 30 天沒有活動的 |
  | `POST /rooms/:roomCode/hide` | 下架，body `{ reason }` |
  | `GET /logs?page=` | 操作紀錄 |

  共用型別放 `shared/`：

  ```ts
  interface AdminPage<T> { items: T[]; page: number; pageSize: number; total: number }

  interface AdminUser {
    id: string;
    email: string;
    displayName: string;
    createdAt: string;
    lastActiveAt: string | null; // 沒有 session 時是 null
    isAdmin: boolean;
    suspendedAt: string | null;
  }

  interface AdminRoom {
    roomCode: string;
    scriptTitle: string | null; // 劇本已刪除時是 null
    gmDisplayName: string; // 帳號已刪除時是「已刪除的使用者」
    status: 'waiting' | 'playing';
    memberCount: number; // 不含 GM
    maxPlayers: number;
    createdAt: string;
    lastActivityAt: string;
  }

  interface AdminLogEntry {
    id: string; // BigInt 轉成字串
    adminDisplayName: string;
    action: 'suspend_user' | 'unsuspend_user' | 'hide_room';
    targetLabel: string; // Email 或房號
    reason: string;
    createdAt: string;
  }
  ```

- **失敗模式**：
  - 未登入回 401，不是管理員回 403，都用 `ApiError`。
  - 對象不存在回 404。
  - 原因空白或超過 200 字回 400，`fields.reason` 寫原因。
  - 停權自己、停權管理員、停權已停權的人、解除沒有停權的人、下架已結束或已下架的房間，都回 409。
  - `page`、`inactive` 格式不對回 400。
  - 前端送出失敗時確認視窗不關閉，顯示錯誤訊息；列表讀取失敗時顯示「讀取失敗，請再試一次。」
- **驗收**：
  - 後端自動化測試涵蓋：非管理員 403、停權後原本的 session 失效、停權後三種登入都被擋、解除停權後可以登入、下架後角色不再是使用中、GM 和其他人加入已下架的房間看到不同的訊息、每個動作都寫入 `admin_logs`、30 天篩選的邊界。
  - Chrome 手動走過三個分頁和頭像選單；1280×720 與窄螢幕沒有橫向捲動；Safari 待驗證。

## Risks / Trade-offs

- **會動到其他組的檔案**：`schema.prisma` 的帳號和房間段落、`currentUser.ts`、`auth/router.ts`、`room-api.ts`、`shared/`。動工前要在 DC 問過帳號組和房間大廳組，各自同意後再改。
- **房間列表在記憶體裡算**：房間數到幾千間以上會變慢。課堂專題的資料量不會到這個程度，到時再加欄位。
- **最後活動不準**：使用者登出後就查不到最後活動，管理員可能誤以為這個人很久沒來。畫面顯示「—」而不是「從未」，避免誤會。
- **下架後房間裡還有人**：會被帶到遊玩結束頁，不會看到下架原因。因為下架是給沒人在玩的房間用的，所以接受這個限制。

## Open Questions

- 管理員能不能看到使用者的 Email？目前設計是可以（搜尋要用），課堂專題不公開上線，先這樣做。
- 預計完成日。
