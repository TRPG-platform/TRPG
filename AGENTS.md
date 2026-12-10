# AGENTS.md

> 給組員和 AI 工具共同遵守的開發規範。
> 狀態：草稿，等開會確認。

**標記說明**

- 【既有】Spectra 文件、開發注意事項、README 或骨架已經這樣做
- 【試行】建議先照做，有意見再提
- 【待確認】要開會確認
- 【待討論】還沒有方案，開會一起討論

看到【待確認】或【待討論】的項目，組員和 AI 都不要自己決定。

---

## 1. 專案介紹

- Takoyaki（章魚燒）：線上 TRPG 平台，課堂專題，不公開上線。【既有】
- 五人團隊，整體採用黑暗色系。【既有】
- 核心不內建任何遊戲規則，規則用「規則模組」接上；第一個模組是百分骰判定。【既有】
- 開發注意事項（擲骰、權限、安全等）：見 `docs/guidelines/trpg-web-development.md`。【既有】

## 2. 技術統一

| 項目       | 選擇                                                                                   | 狀態       |
| ---------- | -------------------------------------------------------------------------------------- | ---------- |
| 專案結構   | npm workspaces（`shared`、`server`、`client`），需要 Node.js 20 以上                   | 【既有】   |
| 前端       | React + Vite + TypeScript、HTML、CSS                                                   | 【既有】   |
| 後端       | Node.js + Express（TypeScript）                                                        | 【既有】   |
| API 串接   | Axios、Fetch（目前骨架用原生 `fetch`）                                                 | 【待討論】 |
| 即時同步   | Socket.IO，11/30 試做後定案（`project-foundation/design.md` 寫已定案，狀態待開會對齊） | 【試行】   |
| 程式碼格式 | ESLint + Stylelint + Prettier                                                          | 【既有】   |
| 資料庫     | PostgreSQL + Prisma（`7.10.1`），規範見第 12 節                                        | 【既有】   |
| 部署       | 還沒決定                                                                               | 【待討論】 |

- 頁面不能直接呼叫 `fetch`（或之後選定的 HTTP 套件），一律經過 `client/src/data/` 資料存取層。【既有】
- 資料存取層用 `VITE_DATA_SOURCE=mock|api` 切換假資料和真資料。【既有】
  - 沒有設定時，預設使用 `api`；如果值不是 `mock` 或 `api`，Vite 啟動時會直接顯示錯誤。
  - 要使用假資料：把 `client/.env.example` 複製成 `client/.env`；修改設定後要重新啟動 Vite。
  - 新增資料讀取函式時，請使用 `readData(path, getMockData, signal)`；假資料放在 `client/src/data/mock.ts`。
- 要新增套件，先在 DC 提出。【試行】

## 3. 專案架構【待討論】

目前 `dev` 上的骨架（PR #11–#15）：

```
client/   前端（React）
server/   後端（Express）
shared/   前後端共用的型別
```

`client/src/` 目前已有：

```
data/     資料存取層
styles/   設計變數（tokens.css）與全站基本樣式（global.css）
```

建議再加：

```
features/    各功能，一個功能一個資料夾
components/  共用元件
```

`server/src/` 照後端共用規格五.1、五.2：一組一個資料夾 `server/src/<功能>/`，只改自己的；共用的放 `server/src/` 最上層；`server/src/index.ts` 每組只加一行掛路由。【待確認】

```
db.ts、errors.ts、currentUser.ts   共用檔，改之前先在 DC 問負責的人
auth/              帳號
characters/        角色卡
scripts/           劇本
rooms/             房間大廳
game-interaction/  遊戲互動
```

- 資料存取層沿用目前骨架的 `client/src/data/`，不改名為 `api/`。【既有】
- 共用型別只放在 `shared/`，其他地方不能重新宣告。【既有】
  - 目前 lint 還無法檢查是否重新宣告（任務 2.2／#9 尚未完成），請自行注意。
  - 修改 `shared/` 後要重新 build（`npm run build -w shared`），因為前後端讀取的是 `shared/dist`；執行 `npm run dev` 時會自動先 build 一次。
- 前端架構確定前，不要搬動或重新命名 `client/` 的資料夾。後端照上面的結構放。

## 4. 檔案、元件與變數命名規範【試行】

| 對象       | 規則                     | 例子               |
| ---------- | ------------------------ | ------------------ |
| 元件檔     | 大駝峰，一個檔案一個元件 | `DiceForm.tsx`     |
| 資料夾     | 小寫加連字號             | `script-import/`   |
| 變數、函式 | 小駝峰                   | `currentSan`       |
| 布林值     | is／has 開頭             | `isHidden`         |
| 常數       | 全大寫加底線             | `MAX_DICE`         |
| 型別       | 大駝峰                   | `Character`        |
| CSS 變數   | `--類別-名稱`            | `--color-bg-panel` |

- 非元件的 `.ts` 檔（例如 `mock.ts`、`config.ts`）怎麼命名。【待討論】

## 5. Figma 介面及共用元件規範

- 設計數值以 `docs/design/figma/README.md` 與 `docs/spectra/changes/project-foundation/design.md` 的 Design Source 表為準。【既有】
- 顏色、字型、圓角一律使用 `client/src/styles/tokens.css` 的設計變數；lint 會擋下十六進位色碼（例如 `#fff`）。【既有】
- 需要新的顏色時，開 PR 修改 `tokens.css`，不要在自己的檔案另外定義。【既有】
- 共用元件要分享並統一使用（目前 `dev` 上還沒有共用元件）。【試行】
- 寫新元件前，先查有沒有現成的共用元件。【試行】
- 共用元件放 `components/`？由誰維護？新增前先在 DC 說一聲並開 PR？【待確認】

## 6. Git 分支命名與合併規範

- 分支命名：`feature/功能-名字`。功能用英文小寫加連字號，名字用自己的暱稱（保留大小寫），例如 `feature/top-nav-Ling`。【試行】
- 功能分支一律開 PR 合併進 `dev`，不能直接 push 到 `dev` 或 `main`。【既有】
- `dev` 什麼時候、由誰合併進 `main`。【待討論】
- 發 PR 前先同步 `dev`，並確認 `npm run build` 能過。【試行】
- 至少一位組員看過才合併；PR 描述寫 `Closes #票號`。【試行】
- 做一小段就發 PR，不要累積一週。【試行】
- Commit 採用 Conventional Commits（約定式提交規範），格式為 `type(scope): description`。【試行】
  - `scope` 可以省略。
  - `type` 用英文，`description` 可以寫中文。
  - 常用類型：`feat`、`fix`、`docs`、`style`、`refactor`、`test`、`chore`、`build`。
  - PR 標題也用同樣格式。
  - 範例：
    - `feat(lobby): 新增房間大廳`
    - `fix(login): 修正登入驗證`
    - `docs(agents): 新增團隊開發規範`
    - `refactor(navbar): 重構導覽列元件`
- 多人做同一頁時怎麼分工、怎麼避免改到同一個檔案。【待討論】

## 7. AI 修改限制【試行】

AI 必須遵守：

1. 只能改這張票列出的檔案。
2. 改共用型別（`shared/`）、共用元件、設計變數（`tokens.css`）、設定檔之前，要先問人。設定檔包含 `package.json`、`eslint.config.js`、`.stylelintrc.json`、`.prettierrc.json`、`tsconfig*.json`、`vite.config.ts`。
3. 不能自己安裝套件、刪除檔案、搬動資料夾。
4. 不能自己 push、合併 PR、修改 Issue。
5. 不能為了讓測試通過，刪掉或改弱測試。
6. 交出前 `npm run build` 和 `npm run lint` 都要通過。
7. 遇到【待確認】或【待討論】的項目，先停下來問人。

## 8. AI 與 Spectra 開發流程

- 規格書一律用 Spectra 格式。【試行】
- 寫程式時要不要用 Spectra 指令，可以自己選。【試行】
- 使用 Spectra 時的流程：【既有】

  ```
  討論（可省略）→ 提案 → 實作 ⇄ 更新需求 → 驗證 → 封存
  /spectra-discuss → /spectra-propose → /spectra-apply ⇄ /spectra-ingest → /spectra-verify → /spectra-archive
  ```

- 規格放在 `docs/spectra/`。目前在專案根目錄執行 `spectra` 讀不到這些規格，Spectra 指令也還沒放進 repo；要怎麼設定和安裝。【待確認】
- 需求改了，先更新規格，再繼續寫程式。【既有】
- 每次只做一個小任務，做完回報再做下一個。【試行】

## 9. 功能測試規範

- 有邏輯的部分（擲骰、規則計算、權限、後端 API）用 TDD：先寫一個會失敗的測試，再寫程式讓它通過；純畫面手動對照 Figma。【待確認】
- 擲骰、權限過濾、同步衝突一定要有自動化測試。【既有】
- 擲骰測試用固定種子；正式環境不能用固定種子。【既有】
- 每合併一到兩頁，在週會撥 30 分鐘一起測；發現的 bug 開成 Issue 並貼上 `bug` 標籤。【試行】
- 測試工具（例如 Vitest、supertest）；目前專案還沒有測試工具，#8 房號檢查需要單元測試。【待討論】

## 10. 跨瀏覽器相容性規範【試行】

- 新增或修改前端頁面、版面、表單或互動元件時，開發完成後須用 Chrome 和 Safari 測試受影響的頁面。整合測試階段再用 Edge 和 Firefox 驗證主要流程。
- 比對時使用相同的視窗寬高，至少測一組桌面尺寸和一組窄螢幕尺寸。確認內容沒有重疊、裁切或非預期的橫向捲動，主要按鈕、表單和彈窗也能正常操作。字型渲染、捲軸等細微差異可以接受。
- 使用較新的 CSS 或 JavaScript 功能前，先確認團隊支援的瀏覽器版本。如果有瀏覽器不支援，須提供替代寫法，確保主要操作仍可完成。
- 回報測試結果時，記錄瀏覽器名稱與版本、視窗尺寸、測試頁面和結果。如果 AI 或開發者的環境無法測某個瀏覽器，標記為「待驗證」，由有該環境的組員補測。
- 發現問題時，記錄重現步驟、預期與實際結果，並附上截圖。修正後補記原因、修正方式和複測結果。

## 11. 開發文件維護規範

- 完成或修改功能後，要更新相關的開發文件。【既有】
- 在 PR 描述裡寫「更新了哪些文件」，沒有就寫「無」。【試行】
- 規格要修改，透過 Spectra change 進行，不能直接改已封存的規格（目前還沒有已封存的規格）。【既有】
- 開發注意事項過時，要開新的 change 修改，不能直接忽略。【既有】
- 「相關文件」包含哪些（README、規格、API 說明……）；目前 repo 有 `README.md`、`docs/guidelines/`、`docs/planning/`、`docs/design/figma/README.md`、`docs/spectra/`。【待討論】

## 12. 資料庫與 Prisma 規範【待確認】

> 第一次設定和常用指令見 `README.md` 的「資料庫（PostgreSQL + Prisma）」。

### 12.1 工具與共用檔案

- 資料庫用 PostgreSQL，讀寫和建表用 Prisma，版本固定 `7.10.1`（不加 `^`）。
- 下面的共用檔案各只有一份，不能自己另建：
  - `server/prisma/schema.prisma`：全專案唯一的 schema，依「帳號、角色、劇本素材、房間大廳、遊戲互動」分段，各組只寫自己的段落。由 Ling 統一管理：要新增或修改 model，先跟 Ling 說；PR 裡動到 `schema.prisma` 的地方，要 Ling 看過才合併。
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
  - 自己寫 SQL 建表或改表（Prisma 不認得，之後會要求清空資料庫）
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
  - 目前劇本（#154）是真的刪除，資料表也沒有 `deletedAt`，要另發 PR 補上。

### 12.5 API 讀寫資料

- Prisma 產生的型別只在 `server/` 內使用；API 回傳前轉成 `shared/` 的共用型別（camelCase），不能直接回傳資料表的原始資料列。
- 原始 SQL 只在 Prisma 寫不出來時使用，一律用 `$queryRaw` 樣板字串帶參數，不用 `$queryRawUnsafe`、`$executeRawUnsafe`。
- 多個寫入要一起成功或一起失敗時，用 `db.$transaction`。跨組的操作由負責的組提供可以傳入 transaction 的函式。
- 錯誤一律丟 `server/src/errors.ts` 的 `ApiError`，由共用的 `errorHandler` 回傳 `{ error: { code, message, fields? } }`，不在各自的 router 另寫錯誤處理。
- 網址前綴一律 `/api/v1/<功能>`，例如 `/api/v1/auth/login`、`/api/v1/characters`；健康檢查維持 `/api/health`，不加 `v1`。
- 網址上的房間用六碼房號（`/api/v1/rooms/:roomCode/...`），進來後再查房間的 UUID。

### 12.6 登入身分

- 取得目前使用者，一律用 `server/src/currentUser.ts` 的 `getCurrentUserId`／`requireAuth`（沿用 #121），不在各組自己讀 cookie 或 header。
  - 帳號組接上真的登入後，由帳號組修改 `currentUser.ts`，各組再把自己的假登入換掉。
  - `currentUser.ts` 和 `db.ts`、`errors.ts` 一樣是共用檔，要改先在 DC 問負責的人。
- 開發時可以用 header `X-Dev-User-Id` 指定測試身分（由 `currentUser.ts` 處理，各組不要自己讀）：
  - 值必須是 UUID。
  - `NODE_ENV=production` 時一律不接受。
- 各組需要的測試資料怎麼加進 `prisma/seed.ts`。【待確認】

### 12.7 測試

- 不能對共用或正式的資料庫跑測試；測試用自己本機另建的資料庫。
- 測試工具和測試檔的位置。【待確認】（同第 9 節）

### 12.8 AI 限制（補充第 7 節）

1. 不能自己執行 `prisma migrate dev`、`prisma migrate reset`、`prisma db push`，要先問人。
2. 不能修改已經合併的 migration。
3. 只能改自己組在 `schema.prisma` 的段落；要動別組的 model（包括加反向欄位）先問人。
4. `schema.prisma`、`prisma.config.ts`、`server/src/db.ts`、`server/.env.example` 視同設定檔，改之前要先問人。
