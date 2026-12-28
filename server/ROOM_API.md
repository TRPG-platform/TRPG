# 房間 API：本機 Prisma 開發版

本分支是本機開發版本，不提供正式登入或跨電腦即時同步。切勿部署到公開伺服器。
此版本已準備全新資料庫使用的 Prisma migration，但尚未執行。舊版手動建立的 `rooms`、`room_members` 使用文字 ID，與新版 UUID 欄位不同；不能直接對既有資料庫套用這份建表 migration。需要先與組員確認 baseline、舊資料轉換與其他組 migration 的順序，並另設測試資料庫驗證。`server/sql/001_rooms.sql` 只保留作舊版參考，不能當作新版本的建表方式。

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

每次開新終端機要重新設定環境變數。如果已設定 `DATABASE_URL`，其內容可能覆蓋其他連線設定，請避免混用。服務只監聽 127.0.0.1:3001；`ROOM_DEV_AUTH` 必須明確啟用且不能在 production 啟用。新版使用 UUID 作為帳號與角色 ID；劇本 PR 的資料庫 ID 目前是文字型別，需與劇本組確認後再加跨組外鍵。

房間流程使用 Prisma Client 的交易和模型操作；為保留併發時的資料列鎖、既有查詢及回傳格式，部分地方仍使用固定 SQL 和參數化查詢。這些查詢同樣透過 Prisma 執行。

除了公開房間清單，每個請求都須提供 UUID 格式的 `x-dev-user-id` 本機測試標頭。這是可自由冒用的臨時測試方式，尚未檢查帳號是否存在；帳號組的共用驗證與 seed 尚未接入。帳號、角色、劇本完成後，應改用已驗證身分，並檢查劇本及角色的所有權、規則與禁止既有角色限制。正式整合前不可公開使用。

| 方法與路徑 | 用途 | JSON 內容 |
| --- | --- | --- |
| POST /api/v1/rooms | 建立房間 | `scriptId`, `ruleSystem`, `maxPlayers`, 可選 `scheduledAt`, `isPublic`, `settings` |
| GET /api/v1/rooms/recruiting | 可公開的等待中房間 | 無 |
| GET /api/v1/rooms/:roomCode/state | 成員查看房間狀態；被管理員下架的房間 `room` 多帶 `hiddenAt`，GM 再帶 `hiddenReason`（#256） | 無 |
| POST /api/v1/rooms/:roomCode/join | 玩家加入／成員重入；被管理員下架的房間一律回 409 `room-hidden`，GM 的訊息帶下架原因（#256） | 無 |
| GET /api/v1/rooms/mine | 我還在裡面的房間（等待中、跑團中），回傳 `status` 與 `role` | 無 |
| DELETE /api/v1/rooms/:roomCode/members/:userId | GM 踢除等待中房間的玩家，之後可以用房號再加入 | 無 |
| POST /api/v1/rooms/:roomCode/leave | 玩家離開等待中或跑團中的房間；跑團中離開後不能再加入 | 無 |
| POST /api/v1/rooms/:roomCode/disband | GM 結束房間；和管理員下架共用 `endRoom` | 無 |
| PATCH /api/v1/rooms/:roomCode/settings | GM 更改房間設定；打開 `disallowExistingCharacters` 時，已選既有角色（加入房間前建立）的玩家變回未選角色並取消準備 | `settings` 物件，只送要更改的開關；`isSceneFullscreen`：場景圖用 700:294 寬版、裁掉上下（全房間同步，預設 `false`＝16:9，舊房間可能沒有這個值） |
| PATCH /api/v1/rooms/:roomCode/character | 玩家選角；尚未驗證角色所有權 | `characterId` |
| PATCH /api/v1/rooms/:roomCode/ready | 玩家準備／取消 | `isReady` 布林值 |
| PATCH /api/v1/rooms/:roomCode/announcement | GM 更改或清除公告 | `body` 字串或 null |
| PATCH /api/v1/rooms/:roomCode/guide | GM 更改團務須知；格式待團隊決定 | `body` 字串或 null |
| PATCH /api/v1/rooms/:roomCode/script | GM 更換劇本；尚未驗證所有權與規則 | `scriptId` |
| POST /api/v1/rooms/:roomCode/start | GM 開始遊戲 | 無 |

例子（本機開發伺服器啟動後）：

```powershell
$headers = @{ 'x-dev-user-id' = '11111111-1111-4111-8111-111111111111' }
$body = @{ scriptId = 'script-test'; ruleSystem = 'CoC 7e'; maxPlayers = 4 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:3001/api/v1/rooms' -Headers $headers -ContentType 'application/json' -Body $body
```

建立後的房號可供查詢與加入；目前前端尚未串接。畫面不會自動同步，Socket.IO、線上狀態和重連仍待整合。網址使用六碼 `:roomCode`，API 欄位改為 camelCase；但完整共用型別、列表分頁和跨組資料仍待整合。錯誤先回傳共用格式，待 `errors.ts` 合併後再改接共用處理器。

## 測試

啟動後端並連上開發資料庫後，可以在另一個終端機執行 `node --test server/tests/room-api-live.test.mjs`。測試建立明確標記的測試房間，完成後將房間設為已結束，測試資料仍保留在資料庫。請勿對正式或共用資料庫執行。測試不會驗證真實帳號、劇本、角色所有權，也不涵蓋即時連線。
