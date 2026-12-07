# 房間 API：本機 Prisma 開發版

本分支是本機開發版本，不提供正式登入或跨電腦即時同步。切勿部署到公開伺服器。
既有 `rooms` 與 `room_members` 已由 SQL 建立，Prisma 模型透過 `@map` 對應原本的資料表與欄位。不要直接執行 `prisma migrate dev`、`prisma db push` 或重設資料庫：目前這個本機資料庫沒有 Prisma 遷移歷史，需要先和組員確認遷移與 baseline 策略。`server/sql/001_rooms.sql` 留存供核對既有資料表結構，並非已完成的 Prisma migration。

啟動前請在 PowerShell 的目前工作階段設定 PostgreSQL 連線資訊與 `ROOM_DEV_AUTH=true`。不要把密碼提交 GitHub。依組員的設定，後端工作目錄存在 `.env` 且未設定 `DATABASE_URL` 時也會載入 `.env`。若沿用之前的終端機環境變數，可使用：

```powershell
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '5432'
$env:PGDATABASE = 'takoyaki_dev'
$env:PGUSER = 'postgres'
$env:PGPASSWORD = Read-Host '請輸入 PostgreSQL 密碼' -MaskInput
$env:ROOM_DEV_AUTH = 'true'
npm.cmd run dev -w server
```

每次開新終端機要重新設定環境變數。如果已設定 `DATABASE_URL`，其內容可能覆蓋其他連線設定，請避免混用。服務只監聽 127.0.0.1:3001；`ROOM_DEV_AUTH` 必須明確啟用且不能在 production 啟用。本機測試可沿用現有文字 ID；組員角色 API 使用 UUID，正式串接時須討論資料轉換與關聯，不能直接假設兩者已相容。

房間流程使用 Prisma Client 的交易和模型操作；為保留併發時的資料列鎖、既有查詢及回傳格式，部分地方仍使用固定 SQL 和參數化查詢。這些查詢同樣透過 Prisma 執行。

除了公開房間清單，每個請求都須提供 `x-dev-user-id` 本機測試標頭，例如 `gm-test`、`pl-test`。這是可自由冒用的臨時測試方式，絕不是登入驗證。帳號、角色、劇本完成後，應改用已驗證身分，並檢查劇本及角色的所有權、規則與禁止既有角色限制。正式整合前不可公開使用。

| 方法與路徑 | 用途 | JSON 內容 |
| --- | --- | --- |
| POST /api/rooms | 建立房間 | `scriptId`, `ruleSystem`, `maxPlayers`, 可選 `scheduledAt`, `isPublic`, `settings` |
| GET /api/rooms/recruiting | 可公開的等待中房間 | 無 |
| GET /api/rooms/:roomCode/state | 成員查看房間狀態 | 無 |
| POST /api/rooms/:roomCode/join | 玩家加入／成員重入 | 無 |
| POST /api/rooms/:roomCode/leave | 玩家離開等待中的房間 | 無 |
| POST /api/rooms/:roomCode/disband | GM 結束房間 | 無 |
| PATCH /api/rooms/:roomCode/settings | GM 更改房間設定 | `settings` 物件，只送要更改的開關 |
| PATCH /api/rooms/:roomCode/character | 玩家選角；尚未驗證角色所有權 | `characterId` |
| PATCH /api/rooms/:roomCode/ready | 玩家準備／取消 | `isReady` 布林值 |
| PATCH /api/rooms/:roomCode/announcement | GM 更改或清除公告 | `body` 字串或 null |
| PATCH /api/rooms/:roomCode/guide | GM 更改團務須知；格式待團隊決定 | `body` 字串或 null |
| PATCH /api/rooms/:roomCode/script | GM 更換劇本；尚未驗證所有權與規則 | `scriptId` |
| POST /api/rooms/:roomCode/start | GM 開始遊戲 | 無 |

例子（本機開發伺服器啟動後）：

```powershell
$headers = @{ 'x-dev-user-id' = 'gm-test' }
$body = @{ scriptId = 'script-test'; ruleSystem = 'CoC 7e'; maxPlayers = 4 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3001/api/rooms' -Headers $headers -ContentType 'application/json' -Body $body
```

建立後的房號可供查詢與加入；目前前端尚未串接。畫面不會自動同步，Socket.IO、線上狀態和重連仍待整合。房間規格使用 `:id` 命名，但目前前端實際傳六碼房號；此版本明確使用 `:roomCode`，要與團隊確認後統一。回傳的資料欄位目前是資料庫的 snake_case，尚未轉成前端共用型別。

## 測試

啟動後端並連上開發資料庫後，可以在另一個終端機執行 `node --test server/tests/room-api-live.test.mjs`。測試建立明確標記的測試房間，完成後將房間設為已結束，測試資料仍保留在資料庫。請勿對正式或共用資料庫執行。測試不會驗證真實帳號、劇本、角色所有權，也不涵蓋即時連線。
