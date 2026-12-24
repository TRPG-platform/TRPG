## 1. 前端票（先用假資料）

- [ ] 1.1 照 p1_TV-04.png 做登入頁：帳號、密碼、立即登入、錯誤訊息、✕ 回首頁；依「Google 與 Discord 登入延後」兩顆按鈕點擊只顯示「即將推出」；假資料層模擬 Log in 成功與帳密錯誤；驗證：手動比對設計圖並測試帳密錯誤情境
- [ ] 1.2 做註冊表單（同一張卡片，從「立即註冊」切換），顯示 Register an account 各欄位錯誤，成功後自動登入並回首頁；驗證：假資料下手動走過 registration errors 範例表四列與成功情境 [after: 1.1]
- [ ] 1.3 做頭像選單（帳號設定、登出）與帳號設定頁（個人資料：上傳／移除頭像、改名稱與字數、加入時間；帳號安全：Email 只顯示、修改密碼彈窗、登入中的裝置彈窗；偏好設定：背景音樂開關與音量、減少動畫開關；刪除帳號彈窗：列出受影響的房間、輸入 Email 才能刪除）；驗證：假資料下改名後帳號設定頁顯示新名稱、換或移除頭像後頂欄頭像跟著更新、目前密碼錯誤時彈窗顯示「目前密碼錯誤」、刪除彈窗列出房名、輸入錯誤 Email 時刪除按鈕維持停用、裝置彈窗可以登出別台、關閉背景音樂後重新整理仍關閉、調整音量後重新整理仍是同一個音量、背景音樂在遊戲外的頁面播放且換頁不重播、進遊戲畫面時暫停、開啟減少動畫後翻頁不播動畫且重新整理後仍開啟、1280×720 不用捲動

## 2. 後端票

- [ ] 2.1 建立使用者資料表並依「密碼用 bcrypt 雜湊」實作 `POST /api/v1/auth/register`，含帳號格式、唯一性（不分大小寫）、密碼長度、名稱長度檢查；驗證：單元測試涵蓋 registration errors 範例表四列
- [ ] 2.2 依「登入狀態用 httpOnly cookie」實作 `POST /api/v1/auth/login` 與 `GET /api/v1/auth/me`，落實 Login persists until logout or expiry（7 天）；驗證：測試正確帳密拿到 cookie、錯誤帳密回 401 且訊息相同、過期 session 的 `/me` 回 401 [after: 2.1]
- [ ] 2.3 實作 Log out 與 Account settings 的 API：`POST /api/v1/auth/logout`、`PATCH /api/v1/auth/me`、`PUT`／`DELETE /api/v1/auth/me/avatar`、`PUT /api/v1/auth/me/password`（成功後結束其他裝置的 session）、`GET`／`DELETE /api/v1/auth/me/sessions`、`GET /api/v1/auth/me/rooms`、`DELETE /api/v1/auth/me`（連帶刪角色卡與劇本、結束擔任 GM 的房間、從其他房間成員中移除；聊天與擲骰紀錄保留並顯示「已刪除的使用者」；被複製的劇本與贊助紀錄保留）；驗證：測試登出後 `/me` 回 401、目前密碼錯誤時密碼不變、改密碼後其他 session 的 `/me` 回 401 而目前這個仍有效、刪除後無法再登入且訊息顯示「已刪除的使用者」 [after: 2.2]

## 3. 串接票

- [ ] 3.1 登入、註冊改接 API，並把 project-foundation 路由守衛的假登入開關換成 `GET /api/v1/auth/me`，登入後回到原本要去的頁面；驗證：未登入開「我的角色」被導向登入頁，登入後回到「我的角色」 [after: 1.2, 2.2]
- [ ] 3.2 頭像選單、帳號設定改接 API；驗證：`VITE_DATA_SOURCE=api` 時改名後重新整理仍是新名稱、登出後回首頁 [after: 1.3, 2.3, 3.1]

## 4. 測試站回饋：登入逾時（2026-12-15）

- [x] 4.1 依 Log in 的「Server does not respond」：登入與初次查詢登入狀態最多等 20 秒，逾時或連不上時顯示提示並讓表單恢復可用；驗證：`client/tests/auth-api.test.mts` 模擬沒有回應的連線，逾時後結束且重試可成功
