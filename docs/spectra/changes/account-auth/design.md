## Context

依賴 project-foundation 的共用 `User` 型別與路由守衛。設計稿只有登入畫面 TV-4，沒有註冊與帳號設定畫面。安全原則見 docs/guidelines/trpg-web-development.md 第 9 節。

## Design Source

- 來源：Figma `x6ouzHCErrn0wFEuoL5nBD`，快照 docs/design/figma/frames/p1_TV-04.png
- 版面：左側標語「把大家的故事放在同一張案上。」（Noto Serif TC 700），右側表單卡片

| 項目 | 值 |
|---|---|
| 表單卡片背景 | `#40313B`，圓角 8px |
| 輸入框背景 | `#211B23`，圓角 8px |
| 立即登入按鈕 | 紫 `#9972AD` 系，圓角 8px |
| 左上角關閉鍵 | ✕，回到首頁 |

註冊表單與帳號設定沿用同一張卡片樣式。

## Goals / Non-Goals

**Goals:**

- 帳號密碼註冊、登入、登出。
- 帳號設定：上傳頭像、修改名稱、修改密碼、刪除帳號。
- 登入狀態 7 天內有效。

**Non-Goals:**

- 忘記密碼、Email 驗證（第一階段不收 Email）。

## Decisions

### 登入狀態用 httpOnly cookie

伺服器在登入後發一個 session，存在 httpOnly、SameSite=Lax 的 cookie。不用存在 localStorage 的 JWT，因為頁面腳本讀得到，遇到 XSS 會被偷走。

### 密碼用 bcrypt 雜湊

密碼只存 bcrypt 雜湊（cost 10 以上），不存原文。

### Google 與 Discord 登入延後

設計稿有「使用 Google 帳號」「使用 Discord 帳號」兩顆按鈕。第一階段按鈕照設計稿顯示，但點了只顯示「即將推出」；實作另開後續規格書 social-login。理由：OAuth 需要向 Google／Discord 申請應用程式與回呼網址，部署主機未定前無法完成。

## Implementation Contract

- **行為**：TV-4 登入頁可登入；點「立即註冊」切換為註冊表單；頭像選單有帳號設定與登出。
- **API**：`POST /api/v1/auth/register`、`POST /api/v1/auth/login`、`POST /api/v1/auth/logout`、`GET /api/v1/auth/me`（未登入回 401）、`PATCH /api/v1/auth/me`（改名稱）、`PUT /api/v1/auth/me/avatar`（上傳頭像）、`DELETE /api/v1/auth/me/avatar`（移除頭像）、`PUT /api/v1/auth/me/password`（改密碼，目前密碼錯誤回 400；成功後結束這個使用者在其他裝置的 session，保留目前這個）、`GET /api/v1/auth/me/sessions`（登入中的裝置：瀏覽器與系統、最後使用時間、是否為目前這台）、`DELETE /api/v1/auth/me/sessions/:id`（登出某一台）、`DELETE /api/v1/auth/me/sessions?others=true`（登出其他所有裝置）、`GET /api/v1/auth/me/rooms`（刪除帳號彈窗用：列出擔任 GM 與以玩家加入、狀態為等待中或跑團中的房間）、`DELETE /api/v1/auth/me`。`GET /api/v1/auth/me` 的回傳要包含 `createdAt`，給「加入時間」用。
- **失敗模式**：輸入錯誤回 400 並附欄位名稱與錯誤訊息；帳密錯誤一律回 401「帳號或密碼錯誤」；帳號重複回 409。
- **驗收**：規格中的每個情境手動走一次；後端對註冊規則表寫單元測試。
- **範圍內**：上述 API、登入／註冊頁、頭像選單、帳號設定頁、路由守衛改接真實登入。
- **範圍外**：OAuth、忘記密碼、Email。

## Risks / Trade-offs

- [刪除帳號連帶刪資料，誤刪無法復原] → 要求輸入登入用的 Email 確認（登入改用 Email 見 #74）。
- [刪除帳號後，聊天與擲骰紀錄仍指向這個使用者] → 訊息保留，發送者顯示「已刪除的使用者」；使用者資料列可以改成匿名化保留，或讓訊息的發送者欄位可為空，資料庫定案時一起決定。
- [後端 12/16 才上完] → 12/16 前前端用 project-foundation 的 mock 資料來源做畫面。

## Open Questions

無。2026-11-21 已決定：帳號設定放在右上角頭像選單，導覽列不放「設定」。2026-12-03 決定帳號設定頁的內容：個人資料（頭像、名稱）、帳號安全（Email 只顯示、改密碼）、刪除帳號三區；不做修改 Email、綁定 Google／Discord、通知設定、贊助紀錄。2026-12-04 決定：改密碼和刪除帳號改成按鈕＋彈窗；刪除彈窗列出受影響的房間；改密碼後登出其他裝置；密碼欄位有顯示／隱藏（沿用 #74 的 PasswordInput）；可以移除頭像；顯示加入時間與名稱字數。同日也決定加入「登入中的裝置」與「減少動畫」：減少動畫只存在這台瀏覽器（localStorage），不跟著帳號存，因為同一個人在手機和電腦上的需求可能不同；開啟時在 `<html>` 加上 `data-reduce-motion`，由 global.css 讓遊戲外的 CSS 動畫瞬間結束，遊戲外的 JS 動畫改用 `isMotionReduced()` 判斷。同日決定：減少動畫只控制遊戲外的頁面，遊戲畫面（`.game-room`）不受影響，遊戲內另有自己的動畫開關。2026-12-05 決定在偏好設定加上「背景音樂」開關：預設開啟，和減少動畫一樣只存在這台瀏覽器（`client/src/data/musicPreference.ts`，localStorage key `takoyaki.backgroundMusic`），只控制遊戲外的頁面；同日選定曲目 Fabulous Slow Mysterious Piano（Pixabay，作者 Ashot_Danielyan，Pixabay Content License，不需署名），檔案放在 `client/public/audio/background-music.mp3`。播放器在 `client/src/features/background-music/`：全站只有一個 `<audio>`，掛在 `App.tsx` 的路由旁邊，用 `router.subscribe` 跟著換頁，換頁不重播；遊戲畫面（目前是 `/preview/game-room/gm`、`/pl`，正式遊戲房路由確定後要加進 `GAME_SCREEN_PATHS`）淡出暫停；瀏覽器擋自動播放，所以等第一次點擊或按鍵才開始；分頁在背景時暫停；音量 0.3，淡入淡出 0.8 秒。2026-12-19 在背景音樂開關下面加上音量滑桿：0–100%，每格 5%，預設 30%（和原本的 0.3 一樣），同樣只存在這台瀏覽器（localStorage key `takoyaki.backgroundMusicVolume`）；拖動時直接套用到正在播的音樂，不淡入淡出；0% 時不播；開關關閉時滑桿停用。iPhone／iPad 的 Safari 不允許網頁改音量（`audio.volume` 固定為 1），在那裡滑桿只有 0% 會讓音樂停下。2026-12-22 在未登入首頁右上角「登入」左邊加上背景音樂開關（紫色喇叭圖示，`client/src/features/home/HomeMusicToggle.tsx`）：和帳號設定的「背景音樂」開關是同一個設定，按下去關閉並換成靜音圖示，再按一次開啟；放在 `HomePage` 裡、疊在導覽列上，沒有改共用的 TopNav（同日 Ling 決定從左上角改到這裡）。登入後的首頁不放。



2026-12-14 決定刪除帳號（`DELETE /api/v1/auth/me`）的做法：使用者資料列軟刪除（填 `deletedAt`，清掉頭像，Email 保留所以不能再註冊），不匿名化；所有裝置登出。角色卡、劇本軟刪除；擔任 GM 且等待中或跑團中的房間改成已結束，以玩家加入且等待中或跑團中的房間移出成員，已結束的房間不動。跨組的部分由各組資料夾提供可傳入交易的函式（`characters/accountDeletion.ts`、`scripts/accountDeletion.ts`、`rooms/accountDeletion.ts`），在同一個交易裡完成。聊天訊息和擲骰紀錄保留，發送者欄位不改；房間成員列表、遊戲聊天室與擲骰紀錄都顯示「已刪除的使用者」，不顯示頭像（前端找不到發送者時顯示這個名稱，因為只有刪除帳號會把人從跑團中的房間移出）。
