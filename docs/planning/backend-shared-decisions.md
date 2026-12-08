# 後端共用部分：要一起決定的事

> 2026-12-08 整理（hehehenglin，票 #145）。對照的是當天還開著的後端 PR：
> #120 Prisma 設定、#121 角色卡、#125／#134／#135／#136 劇本、#126 房間大廳、#128 帳號、#140 遊戲互動。

## 白話說明

- 五個人各寫各的後端，但有些東西**大家都會用到**。現在每組先各做了一套，合併進 `dev` 的時候會互相打架。
- 這份把要決定的事分成三層：
  1. **開工前一定要一起定**（6 件）：不定好，PR 合不進去，或合進去後要大改。
  2. **照現有做法，通知大家就好**：不用開會。
  3. **各組自己定，或 12/23 demo 後再說**。
- 每件都寫了「現在各 PR 怎麼做」和建議（💡），開會時直接選。

---

## 第一層：開工前一定要一起定（6 件）

### 1. 「現在是誰在呼叫」：共用登入檢查

**現在各 PR 怎麼做**

| PR | 做法 |
|---|---|
| #121 角色卡 | `server/src/currentUser.ts` 的 `getCurrentUserId(req)`：讀 `X-Dev-User-Id`，沒帶就當成固定的開發用使用者 |
| #125 劇本 | 環境變數 `SCRIPT_LOCAL_USER_ID` 當作擁有者 |
| #126 房間 | `room-api.ts` 自己讀 `x-dev-user-id`，還要設 `ROOM_DEV_AUTH=true` |
| #140 遊戲互動 | `game-interaction/http.ts` 自己讀 `x-dev-user-id` |
| #128 帳號 | 真的登入（cookie `sid`），但還沒拿出來給別組用 |

四組都寫了「等帳號組做好再換」。

**要決定**
- 函式叫什麼、放哪個檔？
- 開發時要不要保留 `X-Dev-User-Id` 假登入？要的話，怎麼保證正式環境一定關掉？

💡 **建議**
- 沿用 #121 的檔名和函式名稱：`server/src/currentUser.ts`、`getCurrentUserId(req)`，再加一個 `requireAuth`（沒登入回 401）。
- 帳號組（hehehenglin）在 #128 合併後改成讀 cookie，其他組把自己那份換掉。
- 假登入只在開發時能用，正式環境不接受（#121 已經這樣寫）。

### 2. Prisma 設定和遷移檔（migration）

**現在各 PR 怎麼做**

| PR | 做法 |
|---|---|
| #120 | `prisma.config.ts`、`server/src/db.ts`（大家共用的連線） |
| #125 劇本 | 另外有 `prisma7.config.ts`，有遷移檔 |
| #126 房間 | 用手寫 SQL `server/sql/001_rooms.sql`，查詢也是手寫 SQL，沒有 Prisma 遷移檔 |
| #121 角色卡 | 改了 `schema.prisma`，沒有遷移檔 |
| #128、#136、#140 | 用 `prisma migrate dev` 產生遷移檔 |

**要決定**
- 設定檔只留一份嗎？
- 建資料表一律用 Prisma 遷移檔，還是可以手寫 SQL？
- 遷移檔有順序，兩組同時改資料表時怎麼辦？

💡 **建議**
- 設定只用 #120 那一份（`prisma.config.ts`＋`db.ts`），全後端只有一個 `db`。
- 建表一律用 `npm run db:migrate -w server` 產生遷移檔，跟 `schema.prisma` 一起 commit。Prisma 寫不出來的（例如 CHECK），手寫在**同一個遷移檔**最後面。
- 已經合併的遷移檔不能再改。
- 照合併順序：先合的不用動；後合的人先同步 `dev`，刪掉自己的遷移檔重新產生一次。
- 合併順序（有依賴）：#120 設定 → #128 帳號（users）→ 角色卡、劇本 → 房間 → 遊戲互動。

### 3. 資料表分段，跨組的表叫什麼

`schema.prisma` 已經分成五段（帳號、角色、劇本素材、房間大廳、遊戲互動）。

**要決定**
- 每段誰負責？
- 跨組會用到的 model 名稱、id 型別先講好。#140 已經照「約定」寫了 `Room`、`RoomMember`、`Character`、`Asset`（在 `game-interaction/other-groups.ts`），要跟各組實際的名字對上。
- 使用者刪除帳號（軟刪除 `deletedAt`）後，他的角色卡、劇本、房間、訊息怎麼辦？

💡 **建議**
- 一組一段，只改自己那段；要改別段先問。
- 會被別組查的 model，名稱和 id（UUID）在這次開會定下來，寫進這份文件。
- 各組提供給別組用的檢查（例如「是不是房間成員」），放在自己的資料夾裡匯出，別組呼叫，不要各寫一份。

### 4. 錯誤處理

**現在各 PR 怎麼做**

| PR | 做法 |
|---|---|
| #128 帳號 | `server/src/errors.ts`：`ApiError`＋`errorHandler`，回傳 `{ error: { code, message, fields? } }` |
| #140 遊戲互動 | 用 #128 的 `errors.ts` |
| #126 房間 | `room-api.ts` 裡自己又寫了一個 `ApiError` |
| #121 角色卡 | 自己的 `characterErrorHandler` |
| #125 劇本 | 自己的錯誤處理 |

**要決定**：全後端用同一套嗎？錯誤代碼有哪些？

💡 **建議**
- 全部用 `errors.ts` 的 `ApiError`，`index.ts` 最後只掛一個 `errorHandler`。
- 錯誤代碼統一：`validation`(400)、`unauthorized`(401)、`forbidden`(403)、`not-found`(404)、`conflict`(409)、`rate-limited`(429)、`internal`(500)。
- 網址上的 id 不是 UUID 格式：回 404（#140 已經先擋掉，避免變成 500）。

### 5. 檔案放哪，大家都會改的檔案

**現在**：`auth.ts`、`characters/`、`room-api.ts`、`script-api.ts`、`game-interaction/`，各組放法不一樣。
`server/src/index.ts` 每組都改，而且 `express.json()` 的大小上限各寫各的（#121 `1mb`、#126 `64kb`、#125 只在劇本路由 `1mb`、#128 用預設 `100kb`）。
上傳圖片 #121（角色肖像）和 #134（劇本圖片）各做了一套。

💡 **建議**
- 一組一個資料夾：`server/src/<功能>/`（例如 `auth/`、`characters/`、`scripts/`、`rooms/`、`game-interaction/`），只改自己的。
- 共用的放 `server/src/` 最上層：`db.ts`、`errors.ts`、`currentUser.ts`、上傳。
- `index.ts`：每組只加一行 `app.use('/api/v1/xxx', xxxRouter)`（前綴見第 6 件）。`express.json()` 全站一個，上限定一個值；某組要更大，在自己的路由另外設。
- 上傳圖片做成一套共用的（存哪、大小上限、格式、網址），其他組呼叫。
- `shared/`：一組一個型別檔（`characters.ts`、`scripts.ts`…），`shared/src/index.ts` 每組只加自己的匯出。

### 6. API 長什麼樣

**現在**：網址都是 `/api/<功能>`，這點已經一致。列表只有 #125 劇本有分頁：`{ items, page, pageSize, total }`。

**要決定**
- 要不要加版本 `/api/v1/...`（老師建議）？要加就趁現在。
- 列表回傳格式統一成哪一種？
- 成功時直接回物件（#128 這樣做），還是包一層 `{ data }`？

💡 **建議**
- 網址前綴改成 **`/api/v1/<功能>`**（例如 `/api/v1/auth/login`、`/api/v1/characters`），趁現在 PR 還沒合併時一起改，越晚改要動的地方越多。
  - 要改的地方：各組 `index.ts` 掛路由那一行、前端 `client/src/data/` 呼叫的網址、API 文件（openapi）。
  - `/api/health` 要不要也改成 `/api/v1/health`，開會一起定。
- 列表統一照 #125：`{ items, page, pageSize, total }`，參數 `?page=1&pageSize=20`。
- 成功直接回物件，不包 `{ data }`。

---

## 第二層：照現有做法，通知大家就好

這些 #128 帳號已經先這樣做，沒意見就照用：

- **命名**：資料表複數＋底線（`users`）；欄位在資料庫用底線、程式用駝峰（`@map("deleted_at")` → `deletedAt`）。
- **id**：一般資料用 UUID（`gen_random_uuid()`）；紀錄類用自動編號。
- **時間**：`createdAt`、`updatedAt`、`deletedAt`，型別 `timestamptz`；API 回傳 ISO 8601 字串。
- **軟刪除**：`deletedAt` 是 NULL＝沒刪除（老師教的）。
- **回傳前轉成 `shared/` 的型別**，不直接回 Prisma 物件；密碼雜湊、token 絕不回傳（AGENTS.md）。
- **一次改很多表**用 `db.$transaction`。
- **權限一律在後端檢查**，前端藏按鈕不算。
- **改 `shared/` 後要 build**：`npm run build -w shared`。
- **新增套件先在 DC 提**（AGENTS.md）。

## 第三層：各組自己定，或 12/23 demo 後再說

- 各組自己定：欄位用 enum 還是字串、`Json` 還是陣列、文字長度上限、搜尋和排序參數。
- demo 後再說：Socket.IO 細節（事件命名、斷線重連）、測試工具（Vitest／supertest）、CI、統一 log、寄信服務、次數限制要不要共用、RBAC 權限表細節、第三方登入。

---

## 開會後

- 每件的結論寫回這份文件（把 💡 改成「✅ 決定：…」）。
- 要改程式的，各組在自己的 PR 改；共用檔案（`errors.ts`、`currentUser.ts`、上傳）另外開票。
