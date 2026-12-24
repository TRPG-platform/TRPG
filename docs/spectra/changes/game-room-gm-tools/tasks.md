## 1. 前端票（先用假資料）

- [ ] 1.1 照 p1_TV-10.png 與 p1_TV-11.png 做 Role-based game room layout 三欄版面，預留聊天區與擲骰面板位置；驗證：GM 與玩家各開一次，左右欄內容符合規格兩個情境
- [ ] 1.2 做場景區與素材庫（背景／立繪／道具分頁、上傳按鈕依「禁止PL上傳素材」顯示），GM 選背景切換場景；驗證：假資料下 GM 切換到「夜晚的圖書館」，場景區顯示「場景：夜晚的圖書館」 [after: 1.1]
- [ ] 1.3 做 Own character panel（摘要、五個摺疊區、技能（N））、GM player menu（查看角色卡並用 −/+ 調整數值、要求技能檢定、理智檢定）與 View other players' summary；驗證：假資料下技能（5）情境正確、GM 選單有三個選項、玩家點別人只看到摘要 [after: 1.1]
- [ ] 1.4 做備忘錄目前線索（GM 新增、編輯、排序、刪除）與 In-game settings panel（使用規則唯讀、四個開關）；驗證：假資料下 GM 新增線索出現在最下方、玩家視角唯讀 [after: 1.1]
- [ ] 1.5 依「特效以開場 SAN 為基準」與「特效圖層不擋操作」做 Sanity-based screen effects、GM effects switch、Reduced motion and readability；驗證：單元測試 effect levels 範例表五列，手動確認閃爍時仍可輸入聊天、系統開啟減少動態時只剩暗角 [after: 1.3, 1.4]

## 2. 後端票

- [ ] 2.1 依「素材存在伺服器本機資料夾」實作 Asset library 與 Who can upload and delete：上傳（格式、5 MB、每房合計 40 個）、列表、刪除、只給成員讀檔，玩家受「禁止PL上傳素材」限制；驗證：測試 uploads 範例表四列、非成員讀檔 403、設定開啟時玩家上傳被拒
- [ ] 2.2 依「GM 引導視角等於伺服器保存的場景狀態」實作 Switch the scene 的 `scene.set`；驗證：測試玩家送請求被拒、重連拿到目前場景 [after: 2.1]
- [ ] 2.3 實作 GM adjusts player stats 的 `character.adjust`（依 percentile-rules 上下限截斷、只有 GM 可調別人）；驗證：測試 HP 輸入 15、上限 11 時存成 11，玩家調別人被拒
- [ ] 2.4 實作 Shared clue memo（新增、編輯、排序、刪除，每則 200 字、每房 50 則，只有 GM 可改）；驗證：測試 GM 新增後廣播、玩家修改被拒、第 51 則被拒
- [ ] 2.5 依「設定面板與房間大廳共用同一份設定」在 `Room.settings` 加入 `effects`（預設 true），遊戲開始後規則唯讀；驗證：測試遊戲中改規則被拒、改開關會廣播 `settings.updated`

## 3. 串接票

- [ ] 3.1 場景區與素材庫改接 API 與 `scene.updated` 事件；驗證：三個瀏覽器手動走過 Guided scene change [after: 1.2, 2.2]
- [ ] 3.2 角色面板、GM 玩家選單、備忘錄、設定面板改接即時事件；依「玩家列表選單是發起檢定的入口」把要求檢定與理智檢定接到 dice-and-checks 的事件；驗證：GM 調 SAN 後玩家面板 2 秒內更新、GM 新增線索時兩位玩家即時看到 [after: 1.3, 1.4, 2.3, 2.4, 2.5]

## 4. 延後候選（待問卷 Q3-C，若延後就在 12/24 之後做）

- [ ] 4.1 實作 Show and hide portraits and props（前後端）：`scene.showAsset`、`scene.hideAsset`，立繪最多 3 張、道具 1 個；驗證：測試第四張立繪取代最舊的，三個瀏覽器手動走過 Show an NPC portrait [after: 3.1]

## 5. 測試站回饋（2026-12-14）

- [x] 5.1 實作 Personal effects switch：玩家在場景標題列右邊有自己的特效開關，只影響自己的畫面，GM 的房間特效仍是總開關；驗證：`client/tests/effectsPreference.test.mts`，兩個瀏覽器手動確認

## 6. 場景開放給部分玩家（2026-12-14）

- [x] 6.1 依「場景依玩家分開保存」新增每位玩家目前場景的資料表與 migration；驗證：`npm run db:migrate -w server` 產生 migration，舊房間沒有資料時沿用房間場景
- [x] 6.2 實作 Choose who sees the scene 與 Players see only their own scene：`PATCH` 多帶 `playerIds`、`GET` 依身分回傳；驗證：測試 Split the party、Hidden scene is not sent、Reconnect after a split，玩家送切換請求被拒 [after: 6.1]
- [x] 6.3 實作 Show and hide portraits and props 跟著場景：只有同一個場景的玩家看得到；驗證：測試 Portrait stays with its scene [after: 6.2]
- [x] 6.4 做背景縮圖的切換選單（全選、逐一勾選、已在此、預設不勾、選單同寬、觸控點一下打開）；驗證：GM 與兩位玩家三個瀏覽器手動走過 Split the party、Players already in the scene、Nobody selected [after: 6.2]
- [x] 6.5 依「場景顏色從圖片取色」做 GM sees where each player is：玩家列表與背景縮圖的顏色圓點；驗證：單元測試 scene colors 範例表四列，手動確認玩家看不到場景標示 [after: 6.2]

## 7. 改成 GM 開放、玩家自己前往（2026-12-15，取代 6.2、6.4 的切換做法）

- [x] 7.1 做 GM opens a scene to players 的畫面：點縮圖查看場景，旁邊出現「誰可以去」選單；驗證：用假資料伺服器以 GM 和兩位玩家走過 Open a scene to some players、Close a scene
- [x] 7.2 做 Players choose where to go 的畫面：場景地圖改成可以前往的場景清單，前往前先確認；驗證：用假資料伺服器走過 Go to an opened scene、Stay
- [x] 7.3 做 Scroll long scene lists：GM 與玩家的清單共用，第 7 個場景開始捲動；驗證：用 6 個和 12 個場景各看一次
- [x] 7.4 依「GM 開放場景，玩家自己決定去不去」新增資料表與 migration（先問 Ling）；驗證：舊房間沒有資料時，玩家仍在原本的場景（Ling 已同意；migration：`20261215075526_room_scene_access`）
- [x] 7.5 實作開放、前往、查看、讀取的 API 與圖片權限；驗證：測試 Open a scene to some players、Close a scene、Scene that is not open、Reconnect after moving、Hidden scene is not sent [after: 7.4]
- [ ] 7.6 接上真的後端後，用 Chrome 和 Safari 以 GM 和兩位玩家走過全部 Scenario，並移除不用的 `SceneSwitchCard.tsx` 與 `playerIds` 的舊程式和測試（2026-12-15：Chrome 158 主要流程已走過；`SceneSwitchCard.tsx` 已移除；Safari 待驗證） [after: 7.5]

## 8. 長內容不撐長頁面（2026-12-18）

- [x] 8.1 依 Own character panel：技能、持有物、背景、備註和備忘錄預覽一樣高（5.25rem），超過在區塊內捲動，背景與備註的長字串自動換行；驗證：本機放 60 項持有物、3,000 字背景、5,000 字無空格備註，頁面高度不變、文字不被切掉
- [x] 8.2 依 Scroll long scene lists：GM 的 NPC 分頁比照背景清單，第 7 個 NPC 開始在框內捲動；驗證：本機 6 個與 40 個 NPC 各看一次，6 個不捲動、40 個只顯示 3 排
- [x] 8.3 依 Own character panel：技能、持有物、背景、備註的標題右邊加眼睛按鈕，點了用彈出視窗看完整內容（比照備忘錄），可用關閉按鈕或 Esc 關閉；驗證：`client/tests/characterSections.test.mts` 四個區塊都有按鈕、其他區塊沒有，本機放 107 項持有物打開看得到全部
- [x] 8.4 依 Own character panel：技能、持有物、背景、備註一次只展開一個，打開一個時另外三個自動收起，一開始展開技能，屬性不受影響；驗證：`client/tests/characterSections.test.mts` 一開始只有技能展開，本機玩家頁面依序點開四個區塊
- [x] 8.5 依 Personal room memo：備忘錄標題的眼睛換成筆，點了直接打開編輯視窗；視窗標題列只留關閉，儲存、取消、Esc 都會關閉；驗證：本機玩家頁面點筆、輸入、儲存後預覽更新，再點筆按 Esc 不儲存
- [x] 8.6 依 Own character panel：角色欄的技能、持有物、背景、備註改成分頁（技能、持有物、背景、經歷），撐滿左欄、在框內捲動，取代 8.1、8.3、8.4 的高度上限、眼睛按鈕和一次只展開一個（已和 Allen 確認）；HP／MP／SAN 一排、屬性 3×3 固定顯示；驗證：`client/tests/characterSections.test.mts`，本機玩家頁面與 GM 的能力值小視窗各看一次
- [x] 8.7 依 Own character panel：技能依規則模組分類、可收合、可搜尋、兩欄；自訂列顯示項目名稱，沒填也沒加點不列出，母語一定列出；驗證：`client/tests/characterSections.test.mts`，本機預覽頁搜尋「駕駛」只剩移動
- [x] 8.8 依 Own character panel：持有物分類顯示，武器顯示命中，傷害的 +DB 後面帶入傷害加值；「備註」改成「經歷」，只顯示角色卡人際關係、創傷與禁忌有填的項目；驗證：`client/tests/characterSections.test.mts`
- [x] 8.9 PL 遊戲房的聊天與跑團列表撐到底，和左右兩欄底部切齊、玩家列等高；GM 的能力值小視窗拉長到聊天輸入列上方；驗證：Chrome 1440×900、1920×1080 對照 PL 與 GM 預覽頁
