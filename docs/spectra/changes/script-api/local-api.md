# 本機劇本 CRUD API

## 啟動

在 server/.env 設定 DATABASE_URL，另外加入：

```dotenv
NODE_ENV=development
SCRIPT_LOCAL_API=true
SCRIPT_LOCAL_USER_ID=fuyumi-local
```

由根目錄執行 `npm run dev -w server`，後端預設為 http://127.0.0.1:3001。
此模式使用固定測試身分，僅供本機測試，不是正式登入驗證。需同時符合 development 與啟用旗標才提供路由，並綁定 loopback。
正式登入未串接，未啟用時劇本端點回 503，不接受客戶端指定擁有者。

## 已實作

- GET /api/v1/scripts：每頁 4 筆、page、q、status、ruleSystem、tags、sort；tags 支援重複參數且採 AND。
- q 對名稱及規則採不分大小寫的部分比對，對標籤採完整比對。
- sort 為 updatedAt 或 createdAt；同時間依 id 固定排序。
- GET /api/v1/scripts/:id：完整內容。
- POST /api/v1/scripts：可用 title、ruleSystem、category、synopsis、coverUrl、tags、playerMin、playerMax、estimatedHoursMin、estimatedHoursMax、content、publish。
- PATCH /api/v1/scripts/:id：只更新出現的欄位，content 出現則整份替換。
- DELETE /api/v1/scripts/:id：刪除本人資料，in-progress 狀態先回 409。
- 列表不含正文 content，回傳 items、page、pageSize、total，尚未提供狀態 counts。
- API status 對外使用 in-progress，Prisma Client 內部使用 in_progress。
- JSON 請求上限 1 MB。圖片上傳尚未提供，不能把 IndexedDB 的本機圖片 ID 當成可用網址。

## 驗證與限制

已驗證白名單、基本型別、正整數區間、場景父子層級及發布不改遊玩進度。
文字長度、發布必填與完整素材驗證待規格對齊；尚不能視為正式上線版本。
尚未串接前端、個人收藏、狀態 counts、帳號／房間外鍵、完整使用中刪除判斷、樂觀鎖與帳號刪除規則。
房間尚未串接，標記進行中只是暫時的刪除阻擋條件。
新增與更新整份 content 於同一筆資料寫入。更新仍是最後寫入優先，未實作多分頁衝突偵測。

## 測試

`node --import tsx --test tests/script-api-http.test.mjs tests/script-api-validation.test.mjs`

HTTP 測試用記憶體替身驗證路由，不取代本機 PostgreSQL 真實往返測試。
本機新增測試完成後請刪除所建立的測試劇本，不使用 migrate reset。
