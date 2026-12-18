# 後端共用規格

> 2026-12-08 帳號組（hehehenglin）整理，PR #148 全組確認後定案。
> 2026-12-16 全組對照 `dev` 重新決定一次，照決定更新（見各段「12-16」標記）。

## 白話說明

- 五個人各寫各的後端，但有些東西**大家都會用到**：登入檢查、資料庫設定、錯誤處理、檔案位置、網址格式。
- 這份把「大家都照這樣做」的規則寫下來。每一條直接寫怎麼做，後面附一句原因。
- 標「demo 後」的，是規則已經定了、但程式等 12/23 demo 後才改；demo 前寫新程式也照規則寫。
- 有意見請在 DC 提出，全組同意後再改這份。

## 給組員的 AI

- 這份是後端共用部分的依據，寫後端都照這份。
- 每組只改自己的檔案。共用檔案（`db.ts`、`errors.ts`、`currentUser.ts`、`uploads.ts`）要改，先在 DC 問負責的人。
- 標「demo 後」的舊程式，不要自己先改別組的檔案。
- 「之後再說」那段的事，不要自己先決定。

---

## 一、登入檢查

所有功能都要登入才能用（健康檢查 `/api/health` 除外）。

1. **共用的「目前是誰」放在 `server/src/currentUser.ts`**：用 `getCurrentUserId(req)`，再加一個共用的 `requireAuth`（沒登入回 401），各路由掛上就好，不要每個路由自己寫一段「沒登入回 401」。
   - 原因：之後要改登入規則時，只要改一個地方。
   - 12-16：`requireAuth` 還沒做，各路由現在是自己檢查。**demo 後**統一換成 `requireAuth`（包含 `game-interaction/http.ts` 的 TODO）。
2. **登入用 cookie `sid`**：`currentUser.ts` 讀 `sid` cookie，用 SHA-256 雜湊後查 `sessions` 表。已完成（#128）。
3. **開發時保留假登入（`X-Dev-User-Id` 標頭）**：要同時符合「不是正式環境」和「`ROOM_DEV_AUTH=true`」才會開，正式環境一律不接受。
   - 原因：各組不用等帳號功能就能測；預設關掉，才不會被人冒充。

## 二、Prisma 設定與遷移檔

1. **Prisma 設定只有一份**：`prisma.config.ts`＋`server/src/db.ts`，全後端只有一個 `db`。各組不要另外放設定檔。
   - 原因：多份設定會連到不同地方，出錯很難查。
2. **建資料表一律用 Prisma 遷移檔**：用 `npm run db:migrate -w server` 產生，跟 `schema.prisma` 一起 commit。Prisma 寫不出來的（例如 CHECK），手寫在**同一個遷移檔**最後面。不用手寫 SQL 檔。
   - 原因：全部走同一條路，換一台電腦跑一次指令就能建好所有表。
   - 12-16：舊的 `server/sql/001_rooms.sql` 已經沒人用，房間負責人確認後刪掉。
3. **已經合併的遷移檔不能再改**：要改資料表就再產生一個新的。
   - 原因：別人的資料庫已經跑過舊的，改了會對不上。
4. **遷移檔衝突時，後合的人重新產生**：先合的不用動；後合的人先同步 `dev`，刪掉自己的遷移檔，再重新產生一次。
   - 原因：遷移檔有先後順序，這樣順序永遠跟 `dev` 一樣。
5. **新的遷移檔照依賴順序**：會用到別張表的，要等那張表的遷移檔先合併。
   - 原因：後面的表會用到前面的表，順序反了遷移會失敗。
6. **資料庫連線一律用 UTC**：`db.ts` 連線時帶 `-c TimeZone=UTC`，不管資料庫本身設成哪個時區。
   - 原因：Prisma 的 adapter-pg 讀時間欄位時會把時區丟掉、當成 UTC。資料庫預設是台北時區時，資料庫自動填的時間（例如房間建立時間）會多 8 小時。
   - 12-18：已在台北時區的資料庫建房間確認，修正前多 8 小時，修正後正確。修正前寫入的舊資料會早 8 小時，本機資料庫可以重建或不理會。

## 三、資料表

1. **`schema.prisma` 由 Ling 統一管理**：各組要新增或修改 model，先跟 Ling 說；PR 裡動到 `schema.prisma` 的地方，要 Ling 看過才合併。
   - 原因：一個人看整份，比較不會互相蓋掉。
2. **跨組會用到的 model 名稱**：

   | 用途         | model 名稱   |
   | ------------ | ------------ |
   | 使用者       | `User`       |
   | 角色卡       | `Character`  |
   | 劇本         | `Script`     |
   | 房間         | `Room`       |
   | 房間成員     | `RoomMember` |
   | 房間素材     | `RoomAsset`  |
   | 聊天訊息     | `Message`    |
   | 贊助         | `Donation`   |
   - 原因：別組要查這些表，名字先講好。
   - 其他 model（`Session`、`DiceRoll`、`RoomScene`、`Note`、`ScriptFavorite` 等）只有自己那組用，看 `schema.prisma`。

3. **使用者刪除帳號後，分開處理**：
   - 他當 GM 的**進行中房間**改成「已結束」。
   - 他在別人進行中房間的玩家身分**移除**。
   - 聊天訊息**留著**（別人還要看）。
   - 他自己的角色卡、劇本**跟著軟刪除**。
   - 原因：不影響其他玩家，又不留下沒人管的資料。
4. **跨組的檢查由擁有那張表的組寫**：例如「是不是房間成員」由房間組寫、「是不是角色卡擁有者」由角色卡組寫，放在自己的資料夾匯出，別組呼叫。
   - 原因：同一個檢查只有一份，改規則時不會漏改。

## 四、錯誤處理

1. **全部用 `server/src/errors.ts`**：丟 `ApiError`，`server/src/index.ts` 最後只掛一個 `errorHandler`。各組不要另外寫自己的錯誤處理。
   - 原因：前端只要認一種格式。
   - 12-16：現在還有角色卡的 `characterErrorHandler`、劇本的 `scriptBodyError`，**demo 後**併進共用的 `errorHandler`。
2. **錯誤回傳格式固定**：`{ error: { code, message, fields? } }`，`code` 先用下面這些通用的：

   | code                 | HTTP 狀態碼 | 什麼時候用                     |
   | -------------------- | ----------- | ------------------------------ |
   | `validation`         | 400         | 填的資料不對                   |
   | `unauthorized`       | 401         | 沒登入                         |
   | `forbidden`          | 403         | 有登入但不能做這件事           |
   | `not-found`          | 404         | 找不到                         |
   | `conflict`           | 409         | 跟現有資料衝突                 |
   | `payload-too-large`  | 413         | 送來的資料或檔案太大           |
   | `unsupported-image`  | 415         | 檔案格式不支援                 |
   | `rate-limited`       | 429         | 太頻繁                         |
   | `internal`           | 500         | 伺服器出錯                     |
   - 原因：前端可以照 `code` 顯示對應的訊息。
   - **503（外部服務沒設定或暫時不能用）沒有通用代碼**，用各組代碼，例如寄信的 `delivery-failed`、金流的 `payment-not-configured`。
   - **需要分得更細時，各組可以加自己的代碼**：一樣用英文小寫加連字號，HTTP 狀態碼照上表。新增代碼時，同一個 PR 要把它加進下面的「各組代碼一覽」。
   - 原因：「此帳號未註冊」和「密碼錯誤」都是 401，只用通用代碼，前端分不出要顯示哪一句。

   **各組代碼一覽**（12-16 對照 `dev` 整理）

   | 組       | code                     | HTTP 狀態碼 |
   | -------- | ------------------------ | ----------- |
   | 帳號     | `account-not-registered` | 401         |
   | 帳號     | `invalid-credentials`    | 401         |
   | 帳號     | `account-deleted`        | 401         |
   | 帳號     | `wrong-password`         | 400         |
   | 帳號     | `reset-link-invalid`     | 400         |
   | 帳號     | `email-taken`            | 409         |
   | 帳號     | `delivery-unavailable`   | 503         |
   | 帳號     | `delivery-failed`        | 503         |
   | 角色卡   | `character-in-use`       | 409         |
   | 劇本     | `image-too-large`        | 413         |
   | 劇本     | `unsupported-encoding`   | 415         |
   | 房間     | `ready-locked`           | 409         |
   | 遊戲互動 | `no-character`           | 409         |
   | 遊戲互動 | `dice-busy`              | 409         |
   | 遊戲互動 | `asset-limit`            | 409         |
   | 遊戲互動 | `whisper-not-allowed`    | 403         |
   | 贊助     | `payment-not-configured` | 503         |

3. **網址上的 id 格式不對（不是 UUID）回 404**。
   - 原因：對使用者來說就是「找不到」，也避免資料庫報錯變成 500。
4. **看別人的私人資料（例如別人的角色卡）回 404**，不回 403。
   - 原因：不讓人知道「有這筆資料」。

## 五、檔案位置

1. **一組一個資料夾**：`server/src/<功能>/`，只改自己的。共用的放 `server/src/` 最上層：`db.ts`、`errors.ts`、`currentUser.ts`、`uploads.ts`。
   - 資料夾：帳號 `auth/`、角色卡 `characters/`、劇本 `scripts/`、房間 `rooms/`、遊戲互動 `game-interaction/`、贊助 `donations/`、即時同步 `realtime/`。
   - 原因：一眼看出是誰的，改的時候不會碰到別組。
2. **`server/src/index.ts` 每組只加一行掛路由**：例如 `app.use('/api/v1/characters', charactersRouter)`，放在固定位置。
   - 原因：大家都會改這個檔，一組一行最不容易衝突。
   - 12-16：劇本現在佔 4 段、`express.json()` 夾在中間。**demo 後**劇本包成一個 router，`express.json()` 搬到最前面。
3. **送資料的大小上限**：`express.json()` 全站只有一個，用預設值；需要更大的組（例如劇本、角色卡）在自己的路由另外設。
   - 原因：大部分 API 不用收大資料，上限小比較安全。
4. **上傳檔案一律用共用的 `server/src/uploads.ts`**（網址 `/api/uploads`）。
   - 原因：一套上傳程式，檢查格式、大小、存放位置都一樣；之後要改成雲端儲存也只改一個地方。
   - 12-16：頭像、劇本圖片現在還是各用各的一套，**demo 後**搬到 `uploads.ts`（要一起搬舊圖、換資料庫裡的圖片網址）。
5. **`shared/` 型別一組一個檔**：`auth.ts`、`characters.ts`、`scripts.ts`、`donations.ts`、`realtime.ts`、`roomGuide.ts`；房間、遊戲互動的型別在 `models.ts`。`shared/src/index.ts` 每組只加自己的匯出。
   - 原因：跟後端資料夾一樣，各改各的不會衝突。

## 六、API

1. **網址前綴用 `/api/v1/<功能>`**：例如 `/api/v1/auth/login`、`/api/v1/characters`。
   - 原因：老師建議加版本號，之後改 API 不會弄壞舊的。
2. **例外，不加 `v1`**：
   - 健康檢查 `/api/health`：它不是功能 API，不跟著版本走。
   - 圖片檔 `/api/uploads/...`、`/api/script-images/...`：這是直接拿圖片檔，不是 API；資料庫已經存了這些網址，改了舊圖會壞。
3. **網址命名先暫時統一**：複數名詞＋小寫連字號，最多兩層，例如 `/characters`、`/scripts/{id}`、`/rooms/{code}/members`。
   - 之後再改成用金鑰或亂碼保護網址（不讓人猜到網址就能看）。
   - 原因：先統一，大家寫的網址長得一樣；保護的方式之後再一起討論。
4. **列表分頁兩種都可以**：
   - 一般列表用頁碼：回傳 `{ items, page, pageSize, total }`，參數 `?page=1&pageSize=20`。
   - 聊天訊息、擲骰紀錄這種一直往上捲、新資料一直進來的，用 `before`（「給我比這一筆更早的」）往前翻；用頁碼會重複或漏掉。
   - 原因：照資料的特性選，前端知道是哪一種就好。
5. **每頁筆數各功能自己定，寫在下表**：前端可以傳更少，但不能超過上限。新增列表 API 時，同一個 PR 要加進下表。

   | API          | 分頁方式 | 預設 | 上限 |
   | ------------ | -------- | ---- | ---- |
   | 劇本列表     | 頁碼     | 4    | 100  |
   | 聊天訊息     | `before` | 50   | 50   |
   | 擲骰紀錄     | `before` | 50   | 50   |

6. **成功時直接回物件**，不包一層 `{ data: ... }`。
   - 原因：簡單，前端少拆一層。

## 七、照現有做法

下面這些照帳號（#128）的做法：

- **命名**：資料表複數＋底線（`users`）；欄位在資料庫用底線、程式用駝峰（`@map("deleted_at")` → `deletedAt`）。
- **id**：一般資料用 UUID；紀錄類用自動編號。
- **時間**：`createdAt`、`updatedAt`、`deletedAt`，型別 `timestamptz`；API 回 ISO 8601 字串。
- **軟刪除**：`deletedAt` 是 NULL＝沒刪除。
- **回傳前轉成 `shared/` 的型別**，不直接回 Prisma 物件；密碼雜湊、token 絕不回傳。
- **一次改很多表**用 `db.$transaction`。
- **權限一律在後端檢查**，前端藏按鈕不算。

原因：#128 已經這樣做，也符合老師教的和 `AGENTS.md`。

## 八、已經做好的共用功能（照這樣用）

12-16：原本列在「之後再說」、現在已經做好的，改成規則：

- **即時同步**一律用 Socket.IO，放在 `server/src/realtime/`，型別在 `shared/src/realtime.ts`；不要另外開一套連線。
- **寄信**一律呼叫 `server/src/auth/mailer.ts`（Resend＋`fetch`）；沒填金鑰時信件內容印在終端機。
- **次數限制**（登入、寄驗證碼）照 `server/src/auth/loginLimit.ts` 的做法，紀錄存在資料庫（例如 `login_attempts`）。
- **金流**用綠界，放在 `server/src/donations/`；`.env.example` 只放測試商店的值。
- **測試**用 `node:test`，放在 `server/tests/`、`client/tests/`。12-16 決定這週加 `npm test` 一鍵跑全部。

## 九、之後再說

- **各組自己定**：欄位用 enum 還是字串、`Json` 還是陣列、文字長度上限、搜尋和排序參數。
- **12/23 demo 後再說**：CI（開 PR 自動跑測試）、統一 log、權限表細節、部署方式。

原因：這些不影響別組，或現在定太早，先把 demo 做出來。
