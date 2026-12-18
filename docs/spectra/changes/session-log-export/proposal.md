## Why

（#226）跑團結束後，玩家沒有辦法留下這場遊戲的紀錄：房間結束後畫面只剩「房間已結束。」，首頁也不再列出這個房間。開發注意事項第 8 節要求提供團錄匯出，`game-room-chat` 把它列為範圍外、另開規格書，這個 change 就是那份規格書。

## What Changes

- 遊戲房新增「匯出團錄」：GM 和玩家都能把這場跑團的對話和擲骰存成一個 HTML 檔，離線也能閱讀。
- 團錄固定包含劇本名稱、成員與角色、主要頻道、線索、擲骰紀錄，依時間混排；場外、自己的私訊、自己的備忘錄要自己勾選才會加入。
- 每個人只能匯出自己看得到的內容：GM 也不能匯出別人之間的私訊；別人的暗骰，玩家只看到「進行了一次暗骰」，GM 看得到結果。
- 入口有兩處：遊戲房右欄、遊玩結束頁（`/game-end`）。結束頁拿掉導覽列，加上「返回首頁」「匯出團錄」。
- 修正開發注意事項第 8 節「GM 匯出可以包含全部內容」，改成和 2026-12-06 的開會決定一致（GM 看不到別人的私訊）。

## Capabilities

### New Capabilities

- `session-log-export`: 團錄包含哪些內容、誰看得到什麼、檔案格式，以及匯出入口。

### Modified Capabilities

- `room-lobby`: Leave the game room 這條需求寫明結束劇本後所有人前往遊玩結束頁，可以在那裡匯出團錄。

## Impact

- Affected specs: session-log-export（新增）、room-lobby（修改 Leave the game room）
- Affected code:
  - New: `server/src/game-interaction/routes/session-log.ts`（讀取並過濾團錄資料）
  - New: `client/src/features/game-room/` 的匯出視窗與 HTML 產生函式，`client/src/data/` 的團錄讀取函式
  - Modified: `server/src/game-interaction/router.ts`（加一行掛 `/session-log`）、`other-groups.ts`（讀成員、角色、劇本名稱）、`routes/dice.ts`（匯出既有的暗骰過濾函式）
  - Modified: `client/src/features/game-room/` 的 `routes.tsx`、`GameRoomLayout.tsx`（放入口）
  - Modified: `client/src/features/game-end/`（拿掉導覽列，加上兩顆按鈕）
  - Modified: `docs/guidelines/trpg-web-development.md` 第 8 節
  - Modified（要先問人）: `shared/` 新增團錄的共用型別
- Dependencies: game-room-chat（訊息與私訊權限）、dice-and-checks（擲骰紀錄與暗骰規則）、room-lobby（房間成員與結束劇本）。
- 不改資料表，不新增 npm 套件。
