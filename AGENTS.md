# AGENTS.md

> 給組員和 AI 工具共同遵守的開發規範。

---

## 1. 專案介紹

- Takoyaki（章魚燒）：線上 TRPG 平台，課堂專題。
- 五人團隊，整體採用黑暗色系。
- 核心不內建任何遊戲規則，規則用「規則模組」接上；第一個模組是百分骰判定。
- 開發注意事項（擲骰、權限、安全等）：見 `docs/guidelines/trpg-web-development.md`。

## 2. 技術統一

| 項目       | 選擇                                                                    |
| ---------- | ----------------------------------------------------------------------- |
| 專案結構   | npm workspaces（`shared`、`server`、`client`），需要 Node.js 22.22 以上 |
| 前端       | React + Vite + TypeScript、HTML、CSS                                    |
| 前端路由   | React Router 8                                                          |
| 後端       | Node.js + Express（TypeScript）                                         |
| API 串接   | 原生 `fetch`                                                            |
| 即時同步   | Socket.IO                                                               |
| 程式碼格式 | ESLint + Stylelint + Prettier                                           |
| 資料庫     | PostgreSQL + Prisma（`7.10.1`），規範見第 12 節                         |
| 檔案上傳   | multer                                                                  |
| 寄信       | Resend（沒設定金鑰時，驗證碼和連結印在後端終端機）                      |
| 金流       | 綠界（開發一律用測試環境，本機用 ngrok 接付款通知），見開發手冊         |
| 測試       | Node 內建 `node --test`，規範見第 9 節                                  |
| 部署       | Render                                                                  |

- 頁面不能直接呼叫 `fetch`，一律經過 `client/src/data/` 資料存取層。
- 資料存取層用 `VITE_DATA_SOURCE=mock|api` 切換假資料和真資料。
  - 沒有設定時，預設使用 `api`；如果值不是 `mock` 或 `api`，Vite 啟動時會直接顯示錯誤。
  - 要使用假資料：把 `client/.env.example` 複製成 `client/.env`；修改設定後要重新啟動 Vite。
  - 新增資料讀取函式時，請使用 `readData(path, getMockData, signal)`；假資料放在 `client/src/data/mock.ts`。
- 即時連線的寫法見 `docs/guidelines/realtime-integration-preview.md`；前端一律透過 `client/src/data/realtime.ts` 連線。
- 要新增套件，先在 DC 提出。

## 3. 專案架構

```
client/   前端（React）
server/   後端（Express）
shared/   前後端共用的型別
```

`client/src/`：

```
features/    各功能，一個功能一個資料夾；路由寫在各自的 routes.tsx，會自動收集
components/  共用元件（見第 5 節）
data/        資料存取層
auth/        登入狀態與需要登入的頁面保護
styles/      設計變數（tokens.css）與全站基本樣式（global.css）
assets/      圖片等靜態資源
pages/       舊檔，新頁面一律放 features/
```

`server/src/`：一組一個資料夾 `server/src/<功能>/`，只改自己的；共用的放 `server/src/` 最上層；`server/src/index.ts` 每組只加一行掛路由。

```
db.ts、errors.ts、currentUser.ts、room-api.ts、uploads.ts   共用檔，改之前先在 DC 問負責的人
auth/              帳號
characters/        角色卡
scripts/           劇本
rooms/             房間大廳
game-interaction/  遊戲互動
donations/         贊助
admin/             管理後台
realtime/          Socket.IO 即時連線
```

- 資料存取層沿用 `client/src/data/`，不改名為 `api/`。
- 共用型別只放在 `shared/`，其他地方不能重新宣告。
  - lint 不會檢查是否重新宣告，請自行注意。
  - 修改 `shared/` 後要重新 build（`npm run build -w shared`），因為前後端讀取的是 `shared/dist`；執行 `npm run dev` 時會自動先 build 一次。
- 不要搬動或重新命名既有資料夾；要搬先開票討論。

## 4. 檔案、元件與變數命名規範

| 對象              | 規則                     | 例子               |
| ----------------- | ------------------------ | ------------------ |
| 元件檔            | 大駝峰，一個檔案一個元件 | `DiceForm.tsx`     |
| 非元件的 `.ts` 檔 | 小駝峰                   | `characterApi.ts`  |
| 資料夾            | 小寫加連字號             | `script-import/`   |
| 變數、函式        | 小駝峰                   | `currentSan`       |
| 布林值            | is／has 開頭             | `isHidden`         |
| 常數              | 全大寫加底線             | `MAX_DICE`         |
| 型別              | 大駝峰                   | `Character`        |
| CSS 變數          | `--類別-名稱`            | `--color-bg-panel` |

## 5. Figma 介面及共用元件規範

- 設計數值以 `docs/design/figma/README.md` 與 `docs/spectra/changes/project-foundation/design.md` 的 Design Source 表為準。
- 顏色、字型、圓角一律使用 `client/src/styles/tokens.css` 的設計變數；lint 會擋下十六進位色碼（例如 `#fff`）。
- 需要新的顏色時，開 PR 修改 `tokens.css`，不要在自己的檔案另外定義。
- 共用元件放在 `client/src/components/`，寫新元件前先查有沒有現成的：
  - `ConfirmDialog`：刪除、確定離開、確定修改等要再按一次確認的地方一律用它，用法見 `docs/development.md`。
  - `InfoDialog`：單純提示訊息。
  - `CharacterSheetDialog`：角色卡內容視窗。
  - `TopNav`、`RoomTopNav`、`TopNavBackButton`、`HeaderAccountActions`：導覽列。
  - `UserAvatar`：使用者頭像。
  - `useFitToScreen`：依視窗大小縮放畫面。
- 新增或修改共用元件前，先在 DC 說一聲並開 PR。
- 確認視窗一律用 `ConfirmDialog`，不要用瀏覽器的 `window.confirm()`；文字照「標題問句＋一句後果說明＋動作按鈕」的格式，用法見 `docs/development.md`。
- 導覽列返回鍵：子畫面回到該區塊的總覽，總覽回到上一頁（沒有上一頁就回首頁），首頁不顯示返回鍵；用法見 `docs/development.md`。
- 頁面之間跳轉用 React Router 的 `<Link>` 或 `useNavigate()`，不要用 `<a href>`（會整頁重新載入）。

## 6. Git 分支命名與合併規範

- 分支命名：`feature/功能-名字`。功能用英文小寫加連字號，名字用自己的暱稱（保留大小寫），例如 `feature/top-nav-Ling`。
- 功能分支一律開 PR 合併進 `dev`，不能直接 push 到 `dev` 或 `main`。
- 發 PR 前先同步 `dev`，並確認 `npm run build` 能過。
- 至少一位組員看過才合併；PR 描述寫 `Closes #票號`。
- 做一小段就發 PR，不要累積一週。
- Commit 採用 Conventional Commits（約定式提交規範），格式為 `type(scope): description`。
  - `scope` 可以省略。
  - `type` 用英文，`description` 可以寫中文。
  - 常用類型：`feat`、`fix`、`docs`、`style`、`refactor`、`test`、`chore`、`build`。
  - PR 標題也用同樣格式。
  - 範例：
    - `feat(lobby): 新增房間大廳`
    - `fix(login): 修正登入驗證`
    - `docs(agents): 新增團隊開發規範`
    - `refactor(navbar): 重構導覽列元件`

## 7. AI 修改限制

AI 必須遵守：

1. 只能改這張票列出的檔案。
2. 改共用型別（`shared/`）、共用元件、設計變數（`tokens.css`）、設定檔之前，要先問人。設定檔包含 `package.json`、`eslint.config.js`、`.stylelintrc.json`、`.prettierrc.json`、`tsconfig*.json`、`vite.config.ts`。
3. 不能自己安裝套件、刪除檔案、搬動資料夾。
4. 不能自己 push、合併 PR、修改 Issue。
5. 不能為了讓測試通過，刪掉或改弱測試。
6. 交出前 `npm run build` 和 `npm run lint` 都要通過，改到的部分要跑相關測試並通過（指令見第 9 節）。
7. 遇到文件沒寫到、要自己做決定的事，先停下來問人。
8. 每次只做一個小任務，做完回報再做下一個。

## 8. 規格

- 規格放在 `docs/spectra/changes/<功能>/`，大部分是開發初期寫的；之後要不要補寫或更新，各自決定，不強制。
- 規格可能沒有跟著程式更新；規格和程式不一樣時，以程式現況為準，要改之前先問人。

## 9. 功能測試規範

- 擲骰、權限過濾、同步衝突一定要有自動化測試。
- 擲骰測試直接傳入固定點數（`dice.ts` 的亂數來源可以替換）；正式環境一律用 `crypto.randomInt`，不能用固定點數或可預測的亂數。
- 測試工具用 Node 內建的 `node --test`，不另外安裝測試套件。
  - 測試檔放在 `tests/`（劇本 API 等）、`client/tests/`、`server/tests/`。
  - TypeScript 測試要加 tsx：`node --import tsx --test <測試檔>`。
  - 後端另有 `npm run smoke -w server`（快速檢查）和 `npm run check:full -w server`（完整檢查）。
  - 帳號、房間、Socket.IO 的整合測試用 `run-local-integration.ps1`，會在獨立的本機測試資料庫執行。
- 純畫面手動對照 Figma。
- 每合併一到兩頁，在週會撥 30 分鐘一起測；發現的 bug 開成 Issue 並貼上 `bug` 標籤。

## 10. 跨瀏覽器相容性規範

- 專案沒有做 RWD，只支援桌面瀏覽器；不用另外做手機或窄螢幕的版面。
- 新增或修改前端頁面、版面、表單或互動元件時，開發完成後須用 Chrome 和 Safari 測試受影響的頁面。整合測試階段再用 Edge 和 Firefox 驗證主要流程。
- 比對時使用相同的視窗寬高，至少測兩組桌面尺寸（例如 1280×720 和 1920×1080），確認等比例縮放後內容沒有重疊、裁切或非預期的捲動，主要按鈕、表單和彈窗也能正常操作。字型渲染、捲軸等細微差異可以接受。
- 使用較新的 CSS 或 JavaScript 功能前，先確認團隊支援的瀏覽器版本。如果有瀏覽器不支援，須提供替代寫法，確保主要操作仍可完成。
- 回報測試結果時，記錄瀏覽器名稱與版本、視窗尺寸、測試頁面和結果。如果 AI 或開發者的環境無法測某個瀏覽器，標記為「待驗證」，由有該環境的組員補測。
- 發現問題時，記錄重現步驟、預期與實際結果，並附上截圖。修正後補記原因、修正方式和複測結果。

## 11. 開發文件維護規範

- 完成或修改功能後，要更新相關的開發文件：
  - `README.md`：專案介紹、本機啟動、測試指令
  - `docs/development.md`：開發設定、資料庫、金流、部署、共用元件用法
  - `docs/guidelines/`：開發注意事項、即時連線
  - `docs/planning/`：後端共用規格、討論紀錄
  - `docs/testing/`：測試帳號、測試劇本
  - `docs/design/figma/README.md`：設計數值
  - `server/ROOM_API.md`：房間 API
- 在 PR 描述裡寫「更新了哪些文件」，沒有就寫「無」。
- 規格直接改 `docs/spectra/changes/` 裡對應功能的檔案（見第 8 節）。
- 開發注意事項過時要跟著更新，不能直接忽略。

## 12. 資料庫與 Prisma 規範

> 第一次設定和常用指令見 `docs/development.md` 的「資料庫（PostgreSQL + Prisma）」。

### 12.1 工具與共用檔案

- 資料庫用 PostgreSQL，讀寫和建表用 Prisma，版本固定 `7.10.1`（不加 `^`）。
- 下面的共用檔案各只有一份，不能自己另建：
  - `server/prisma/schema.prisma`：全專案唯一的 schema，依「帳號、角色、劇本素材、房間大廳、遊戲互動、贊助、管理後台」分段，各組只寫自己的段落。由 Ling 統一管理：要新增或修改 model，先跟 Ling 說；PR 裡動到 `schema.prisma` 的地方，要 Ling 看過才合併。
  - `server/prisma.config.ts`：Prisma 設定。
  - `server/src/db.ts`：全後端唯一的 `PrismaClient`。一律 `import { db } from './db.js'`，不能自己 `new PrismaClient()`。
- 讀 `.env` 用 Node 內建的 `process.loadEnvFile`，不另外安裝 `dotenv`。
- `server/src/generated/prisma` 由 `prisma generate` 產生，不進 git。
- `server/.env` 不能 commit；新增環境變數時，同步更新 `server/.env.example`。

### 12.2 建表與改表

- 一律用 Prisma migrate，流程：
  1. 改 `schema.prisma` 自己組的段落。
  2. 執行 `npm run db:migrate -w server`，產生新的 migration 並更新自己的資料庫。
  3. 把 `schema.prisma` 和新的 migration 資料夾放在同一個 PR。
- 拉到別人的新 migration 後，在 `server/` 執行 `npx prisma migrate deploy`，讓自己的資料庫跟上。
- 不能做的事：
  - 自己寫 SQL 建表或改表（Prisma 不認得，之後會要求清空資料庫）；`server/sql/001_rooms.sql` 是舊版參考，不能拿來建表
  - `prisma db push`（不留 migration，別人的資料庫會跟你不一樣）
  - 對共用資料庫執行 `prisma migrate reset`（會清空所有資料）
  - 修改已經合併進 `dev` 的 migration；要改就新增一個 migration
- Prisma 寫不出來的 CHECK 限制，手動加在同一個 migration 的 `migration.sql` 最後一段，並寫註解說明。
- 發 PR 前同步 `dev`。migration 衝突時，後合併的人重新產生：先合併的不用動；後合併的人刪掉自己還沒合併的 migration，再執行 `db:migrate` 重新產生。

### 12.3 命名與型別

| 對象            | 規則                                  | 例子                                      |
| --------------- | ------------------------------------- | ----------------------------------------- |
| model           | 大駝峰、單數                          | `RoomMember`                              |
| table           | 小寫加底線、複數，用 `@@map`          | `@@map("room_members")`                   |
| 欄位            | 程式用小駝峰，資料庫用底線，用 `@map` | `roomId String @map("room_id")`           |
| 外鍵欄位        | 對方 model 名稱加 `Id`                | `roomId`、`senderId`                      |
| 主鍵            | 一般資料用 UUID，由 Prisma 產生       | `id String @id @default(uuid()) @db.Uuid` |
| 主鍵（紀錄類）  | 自動編號，例如登入紀錄                | `id BigInt @id @default(autoincrement())` |
| 指到別張表的 id | 型別和對方主鍵一樣                    | `gmId String @map("gm_id") @db.Uuid`      |
| 時間            | 帶時區、毫秒                          | `@db.Timestamptz(3)`                      |

- 欄位用 `Json` 還是陣列，各組自己決定；用 `Json` 的話，要在 model 註解寫明內容格式。
- 固定選項（例如狀態）用 Prisma `enum` 還是 `String` 加 CHECK，各組自己決定。
- 布林欄位照第 4 節用 is／has 開頭，資料庫一樣用 `@map` 轉成底線，例如 `isHidden Boolean @default(false) @map("is_hidden")`。

### 12.4 跨組外鍵與刪除

- 要連到別組的 table 前，先在 DC 問對方 model 名稱和主鍵型別。
- Prisma 規定 relation 兩邊都要寫。要在別組的 model 加反向欄位，先問那一組，對方同意後再改。
- 被指到的 model 要先合併進 `dev`；對方還沒合併時，先不寫 `@relation`，之後另發 PR 補外鍵。
- 帳號刪除時的處理照 `docs/planning/backend-shared-spec.md`（#148）。
- 房間、角色、劇本、素材一律軟刪除：
  - model 加 `deletedAt DateTime? @map("deleted_at") @db.Timestamptz(3)`，刪除時寫入時間，不真的刪掉資料列。
  - 查詢時一律加 `deletedAt: null` 條件，已刪除的資料不回傳給前端。
  - 連到這些 model 的外鍵 `onDelete` 用 `Restrict`，避免真的刪除時把別組的資料一起刪掉。

### 12.5 API 讀寫資料

- Prisma 產生的型別只在 `server/` 內使用；API 回傳前轉成 `shared/` 的共用型別（camelCase），不能直接回傳資料表的原始資料列。
- 原始 SQL 只在 Prisma 寫不出來時使用，一律用 `$queryRaw` 樣板字串帶參數，不用 `$queryRawUnsafe`、`$executeRawUnsafe`。
- 多個寫入要一起成功或一起失敗時，用 `db.$transaction`。跨組的操作由負責的組提供可以傳入 transaction 的函式。
- 錯誤一律丟 `server/src/errors.ts` 的 `ApiError`，由共用的 `errorHandler` 回傳 `{ error: { code, message, fields? } }`，不在各自的 router 另寫錯誤處理。
- 網址前綴一律 `/api/v1/<功能>`，例如 `/api/v1/auth/login`、`/api/v1/characters`；健康檢查維持 `/api/health`，不加 `v1`。
- 網址上的房間用六碼房號（`/api/v1/rooms/:roomCode/...`），進來後再查房間的 UUID。
- 目前不符合上面規則、之後要修的地方（新程式不要照著寫）：
  - 角色卡另外掛了 `characterErrorHandler`，劇本另外掛了 `scriptBodyError`。
  - 劇本圖片還保留沒有 `v1` 的 `/api/script-images`。

### 12.6 登入身分

- 取得目前使用者，一律用 `server/src/currentUser.ts` 的 `getCurrentUserId(req)`（`index.ts` 已經全域掛上 `resolveCurrentUser`），沒登入時回 `null`；不在各組自己讀 cookie 或 header。
  - 登入狀態存在 `sid` cookie，由 `currentUser.ts` 查資料庫的 session；過期、已刪除或停權的帳號一律當成沒登入。
  - `currentUser.ts` 和 `db.ts`、`errors.ts` 一樣是共用檔，要改先在 DC 問負責的人。
- 開發時可以用 header `X-Dev-User-Id` 指定測試身分（由 `currentUser.ts` 處理，各組不要自己讀）：
  - 要在 `server/.env` 設 `ROOM_DEV_AUTH=true` 才會生效。
  - 值必須是 UUID。
  - `NODE_ENV=production` 時一律不接受。
- 測試帳號見 `docs/testing/test-account.md`。
- 要在 `server/prisma/seed.ts` 加測試資料，先在 DC 問過再改。

### 12.7 測試

- 不能對共用或正式的資料庫跑測試；測試用自己本機另建的資料庫。
- 測試工具和測試檔的位置見第 9 節。

### 12.8 AI 限制（補充第 7 節）

1. 不能自己執行 `prisma migrate dev`、`prisma migrate reset`、`prisma db push`，要先問人。
2. 不能修改已經合併的 migration。
3. 只能改自己組在 `schema.prisma` 的段落；要動別組的 model（包括加反向欄位）先問人。
4. `schema.prisma`、`prisma.config.ts`、`server/src/db.ts`、`server/.env.example` 視同設定檔，改之前要先問人。
