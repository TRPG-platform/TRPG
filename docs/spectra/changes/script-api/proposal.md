# 劇本 API 第一批

狀態：契約草案。資料庫結構、登入介面、圖片上傳服務與團隊審查尚待對齊。

## 目的

把劇本從單一瀏覽器的 localStorage 保存，改為可由登入使用者透過後端保存及讀取。
本文件定義 HTTP 契約，不決定資料庫種類、ORM 或資料表拆分方式。

## 範圍

第一批提供列表、完整內容讀取、新增、更新、刪除。
後續批次提供個人收藏、圖片上傳、匯入匯出、分享與房間生命週期串接。
第一批列表保留搜尋、標籤多選、規則與狀態篩選及時間排序；收藏優先排序待收藏 API 一起串接。
所有下列契約均為提案，現有文件未決定的細節不視為已定案。

## API 契約提案

| 方法 | 路徑 | 成功 | 回傳 |
| --- | --- | --- | --- |
| GET | /api/v1/scripts | 200 | `{ items, page, pageSize, total, counts }` |
| GET | /api/v1/scripts/:id | 200 | 完整劇本 |
| POST | /api/v1/scripts | 201 | 新建後完整劇本 |
| PATCH | /api/v1/scripts/:id | 200 | 更新後完整劇本 |
| DELETE | /api/v1/scripts/:id | 204 | 無本文 |

列表只回傳目前登入使用者的劇本。items 為卡片摘要，不包含章節正文、NPC 或 PL 行動等完整內容。
讀取單份、新增、更新回傳摘要欄位與完整 content。
POST 由伺服器產生唯一 id、ownerId、createdAt、updatedAt。
PATCH 只更新白名單內有出現的欄位；content 有出現時整份替換，沒有出現時保留。
content 的所有陣列都必須提供；空陣列表示清空，避免局部資料誤刪。
一般保存不得修改遊玩進度。首次發布只把 draft 轉為 published；再次發布保留遊玩進度。

### 列表查詢

- q：依劇本名稱、標籤或規則搜尋。
- status：draft、published、in-progress、completed，未提供表示全部。
- ruleSystem：完整比對規則。
- tags：重複 query 參數，例如 `tags=現代&tags=調查`，同時包含所有已選標籤。
- page：從 1 開始，預設 1；pageSize 固定 4，沿用原規格。
- sort：updatedAt 或 createdAt，預設 updatedAt，時間由新到舊；同時間以 id 固定排序。
- total 是篩選後且分頁前的總數。
- counts 含 all、draft、published、in-progress、completed；計數範圍是否跟隨搜尋需與前端及團隊確認。
- 無效參數回 400；超出最後頁回空 items 與實際 total，不默默修改 query。

### 可寫欄位

- title、ruleSystem、category、tags、synopsis、coverUrl。
- playerMin、playerMax、estimatedHoursMin、estimatedHoursMax。
- content：`{ chapters, scenes, npcs }`。
- publish：布林；省略或 false 表示一般保存，true 表示發布，不提供取消發布功能。

不接受客戶端指定 ownerId、createdAt、updatedAt、sceneCount 或遊玩狀態。
sceneCount 由沒有 parentId 的場景數量計算。
建立時未發布為 draft；已發布但尚未遊玩為 published，卡片不顯示標籤。
in-progress 表示遊玩未結束，completed 表示遊玩結束；只有房間服務可觸發相關狀態轉換。
同一劇本多房間時的狀態聚合規則待房間負責人確認，不能自行以任一房間結束代表全部完成。

### content 結構

- chapters：有順序的 `{ id, name, notes }[]`。
- scenes：有順序的 `{ id, name, notes, parentId, imageUrl, actions }[]`。
- actions：有順序的 `{ id, action, content }[]`。
- npcs：有順序的 `{ id, name, notes, imageUrl }[]`。
- 場景 parentId 為 null，調查處 parentId 指向同劇本的場景；不允許自指、孤兒或第三層。
- 陣列順序就是顯示順序；不從名稱推斷章節或父子關係。
- 目前前端場景與 NPC 為整份劇本共用，不新增尚未實作的章節歸屬限制。
- 元素 ID 在各自集合內唯一；action ID 在其所屬場景內唯一。
- 圖片不得把 blob URL 或 script-image: 本機識別碼當成後端可存取網址；既有圖片遷移需獨立處理。
- 圖片正式參照格式、上傳權限、可用網域及清理策略由素材服務對齊後決定。

### 驗證與錯誤

沿用既有劇本規格的欄位限制，草稿與發布所需完整程度需先對齊再實作；不自行用發布限制阻擋空白草稿。
通過驗證後才進行完整寫入；章節、場景及 NPC 更新應原子化，不可只存一半。
401：未登入；403：非本人劇本；404：劇本不存在；409：劇本仍被使用而無法刪除。
400：JSON 格式、query 或欄位驗證失敗；500：未預期的伺服器錯誤，不回傳內部資料庫資訊。
錯誤本文提議 `{ error: { code, message, fields? } }`，須與團隊統一格式。
錯誤訊息不得包含其他使用者的劇本正文或資料庫憑證。

## 實作前需對齊

1. 資料庫類型、連線模組、資料結構與相關分支。
2. 登入 middleware 提供使用者身分的位置、session 或 token 的處理方式。
3. 後端錯誤格式、欄位限制、草稿是否允許空白、請求大小上限。
4. 圖片上傳與既有 IndexedDB 圖片如何轉成伺服器資源。
5. 房間是否使用劇本快照、使用中刪除判斷方式、多房間狀態如何聚合。
6. 更新衝突策略：多分頁編輯時是否用版本號或條件請求，避免最後寫入無提示覆蓋。
7. shared 型別與目前前端本機欄位的映射，定案後統一調整。

## 測試規格

- 未登入不能列出、讀取、新增、更新或刪除劇本。
- A 不可讀取、更新或刪除 B 的劇本，列表也不包含 B 的資料。
- 首次存草稿後列表只增加一筆，取得完整內容與原資料相同。
- 發布後同 ID 變為 published，不變為 completed；再儲存不退回 draft。
- 一般更新或再次發布不改變 in-progress 與 completed。
- 建立時間保持不變；成功保存更新最後保存時間；驗證失敗不更新內容或時間。
- 場景、調查處、圖片參照、NPC、PL 行動與陣列順序可往返保存。
- 不合法的父子關係、重複 ID、非法欄位及未知狀態被拒絕，資料維持原樣。
- 多標籤為 AND；組合搜尋、規則與狀態的結果、total 及分頁一致。
- 時間相同的排序穩定；超出頁數回空列表。
- 使用中的劇本刪除回 409；其他劇本可正常刪除，後續查詢不存在。
- 模擬資料庫寫入失敗時不回成功，也不留下部分更新。

本文件僅為測試規格，並非已執行的自動測試或已完成的 API。
