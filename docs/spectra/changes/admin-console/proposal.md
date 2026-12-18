## Why

網站目前沒有管理員。有人亂來時沒有辦法讓他不能登入；放太久、沒人在玩的房間會一直停在等待中或跑團中，房間裡的角色也一直是「使用中」（#151），不能帶去別的房間，成員首頁的「近期開團」也會一直列著這些房間。2026-12-18 Ling 決定第一版管理後台的範圍（討論紀錄：Claude Doc「Takoyaki 管理員頁面討論事項」）。

## What Changes

- 帳號加上管理員身分（`role = admin`）。管理員從同一個登入頁登入，頭像選單多一個「管理後台」，可以進入 `/admin`。所有管理員權限都一樣，不分等級。
- 使用者管理：用 Email 或顯示名稱搜尋，看註冊時間和最後活動時間，可以停權、解除停權。停權只有永久和解除兩種，停權時會一併登出這個人所有的裝置，之後他也不能再登入（密碼、Google、Discord 都擋）。
- 房間下架：列出所有等待中和跑團中的房間，依最後活動時間排序，可以只看超過 30 天沒有活動的房間。下架等於替 GM 解散房間，並記錄原因；GM 之後用房號或房間網址進房時，會看到下架原因。
- 操作紀錄：停權、解除停權、下架都要填原因，並寫進操作紀錄，管理員可以在後台查看。
- 不做：劇本下架（劇本目前只有擁有者看得到）、檢舉、上傳圖片管理、全站公告、數據總覽、「設為管理員」按鈕。

## Capabilities

### New Capabilities

- `admin-console`: 管理員身分與權限、管理後台頁面、使用者停權、房間下架、操作紀錄。

### Modified Capabilities

- `user-account`: Log in 加上停權帳號不能登入；Log out 的頭像選單，管理員多一個「管理後台」。
- `join-room`: Join refusals 加上房間已被管理員下架的情況，GM 看得到原因。

## Impact

- Affected specs: admin-console（新增）、user-account（修改 Log in、Log out）、join-room（修改 Join refusals）
- Affected code:
  - New: `server/src/admin/`（後台 API、管理員檢查、操作紀錄），在 `server/src/index.ts` 加一行掛 `/api/v1/admin`
  - New: `client/src/features/admin/`（管理後台頁面）、`client/src/data/admin.ts`（後台的資料讀取函式，假資料放 `mock.ts`）
  - Modified（要先問 Ling 以外的負責人）:
    - `server/prisma/schema.prisma`：`users` 加 `role`、`suspended_at`（帳號段落），`rooms` 加 `hidden_at`、`hidden_reason`（房間大廳段落），新增 `admin_logs`，加一個 migration
    - `server/src/currentUser.ts`：停權的帳號不算登入中（共用檔）
    - `server/src/auth/router.ts`：三種登入都擋停權帳號，`/me` 回傳是否為管理員（帳號組）
    - `server/src/room-api.ts`：把解散房間抽成可以共用的函式；加入房間和讀取房間時，被下架的房間回覆下架原因（房間大廳組）
    - `shared/`：`Me` 加 `isAdmin`，新增後台 API 的共用型別
  - Modified: `client/src/features/auth/LoginForm.tsx`（停權訊息）、頭像選單、路由加 `/admin`、加入房間頁和房間頁顯示下架原因
- Dependencies: account-auth（登入、session）、room-lobby（解散房間、房間狀態）、join-room（加入房間的拒絕訊息）。
- 不新增 npm 套件。
