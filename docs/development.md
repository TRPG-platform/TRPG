# 開發手冊

給組員看的本機設定與開發說明。專案介紹見 [README](../README.md)，團隊開發規範見 [AGENTS.md](../AGENTS.md)。

## 資料夾

- `client/`：前端（React + TypeScript + Vite）
- `server/`：後端（Node.js + Express + TypeScript）
- `shared/`：前後端共用的型別

## 本機啟動

需要 Node.js 22.22 以上（React Router 8 的要求）。用 `node -v` 確認版本。

第一次啟動前，先照下面「資料庫」一節設定好 PostgreSQL 和 `server/.env`。只想看前端畫面的話，可以跳過資料庫，改用 mock 模式（見「前端資料來源」）。

```bash
npm install
npm run dev
```

- 前端：http://localhost:5173
- 後端健康檢查：http://localhost:3001/api/health → `{ "ok": true }`
- 前端的 `/api/*` 會自動轉給後端。
- `npm run dev` 會先 build 一次 `shared/`；之後改了 `shared/` 要自己執行 `npm run build -w shared`。

## 前端資料來源

頁面不直接呼叫 `fetch`，一律透過 `client/src/data/` 讀資料。用 `VITE_DATA_SOURCE` 切換：

| 值 | 說明 |
| --- | --- |
| `api`（預設） | 呼叫真的後端，需要資料庫 |
| `mock` | 使用 `client/src/data/mock.ts` 的假資料，不用開後端 |

要用 mock 模式：把 `client/.env.example` 複製成 `client/.env`（內容就是 `VITE_DATA_SOURCE=mock`），再從根目錄執行 `npm run dev -w client`。修改設定後要重新啟動 Vite。

新增資料讀取函式時用 `readData(path, getMockData, signal)`，假資料放在 `client/src/data/mock.ts`。

## 資料庫（PostgreSQL + Prisma）

後端用 Prisma 讀寫 PostgreSQL。資料表定義在 `server/prisma/schema.prisma`，依「帳號、角色、劇本素材、房間大廳、遊戲互動、贊助、管理後台」分段，各組寫在自己的段落。完整規範見 [AGENTS.md 第 12 節](../AGENTS.md)。

1. 在自己電腦裝 PostgreSQL，建一個空的資料庫（例如 `takoyaki`）。
2. 把 `server/.env.example` 複製成 `server/.env`，填入自己的 `DATABASE_URL`，並加上一行 `NODE_ENV="development"`（用途見下面「寄信」）。`.env` 不要 commit。
3. 在 `server/` 執行 `npx prisma migrate deploy` 建立資料表。
4. 需要測試資料時執行 `npm run db:seed -w server`。測試帳號見 [docs/testing/test-account.md](testing/test-account.md)。

常用指令（從根目錄執行）：

| 指令 | 用途 |
| --- | --- |
| `npm run db:migrate -w server` | 改了 `schema.prisma` 後執行：產生 `server/prisma/migrations/` 下的遷移檔並更新資料庫，遷移檔要一起 commit |
| `npx prisma migrate deploy`（在 `server/`） | 拉到別人的新 migration 後執行，讓自己的資料庫跟上 |
| `npm run db:generate -w server` | 重新產生 Prisma 的程式碼（`server/src/generated/prisma`，不進 git）；`npm run build` 會自動執行 |
| `npm run db:seed -w server` | 寫入測試資料；只能寫進自己電腦的資料庫，連到其他主機會停下來 |
| `npm run db:studio -w server` | 開啟 Prisma Studio，用瀏覽器看資料表內容 |

Prisma 產生的型別只在 `server/` 內部使用，API 回傳前轉成 `shared/` 的共用型別。

## 寄信（Resend）

`server/.env` 的 `RESEND_API_KEY` 留空，並設定 `NODE_ENV="development"` 時，不會真的寄信，驗證碼和重設密碼連結會印在後端終端機，本機開發直接看終端機就好。

沒有設定 `NODE_ENV="development"` 時，註冊和忘記密碼會顯示「信件寄送服務尚未設定」，`npm run smoke -w server` 和 `npm run check:full -w server` 的寄信項目也會失敗。

## 贊助金流（綠界測試環境）

贊助頁用綠界 ECPay 的信用卡付款，規格見 `docs/spectra/changes/donate-payment/`。
開發時一律用綠界的**測試環境**：用測試卡號付款，不會真的扣款。

不測付款就不用設定：`server/.env` 沒填綠界設定時，按「前往付款」會顯示「金流尚未設定，目前無法付款。」，其他功能照常。

要在本機走完一次付款：

1. 把 `server/.env.example` 裡綠界那一段（`ECPAY_` 開頭的四行和 `PUBLIC_API_URL`）複製到 `server/.env`。`ECPAY_` 那四行是綠界公開的測試商店，直接用就好。
2. 付款成功後，綠界會從它自己的伺服器打通知到我們的後端，所以後端要有外網連得到的網址。本機用 ngrok：
   1. 到 [ngrok.com](https://ngrok.com) 註冊免費帳號，安裝（Windows：`winget install ngrok.ngrok`；Mac：`brew install ngrok`），再執行 `ngrok config add-authtoken <你的 token>`。
   2. 執行 `ngrok http 3001`，`Forwarding` 那一行就是你的固定網址（免費帳號每次都一樣，不用另外「建立 domain」，那是付費功能）。
   3. 把這個網址填進 `server/.env` 的 `PUBLIC_API_URL`，例如 `PUBLIC_API_URL="https://xxxx.ngrok-free.app"`。
3. 前端用 api 模式，照常 `npm run dev`，**另外開一個終端機**執行 `ngrok http 3001`，測試期間不要關。
4. 登入後到贊助頁按「前往付款」，在綠界頁面先關掉「測試環境」的提示，再填：
   - 卡號 `4311-9522-2222-2222`，有效期限填今天以後的月份，安全碼 `222`
   - 持卡人姓名、手機、Email 填假的就好
5. 付完會回到 `/donate/result/:id` 顯示結果，「我的贊助紀錄」會多一筆。

注意：

- 付完導回網站時走的是 `APP_URL`（預設 `http://localhost:5173`），不經過 ngrok，所以前端要開在 5173。
- 沒開 ngrok 也能付款，但綠界的通知進不來，結果頁會一直停在「付款處理中…」。
- 綠界的商店代號和金鑰只能放在 `server/.env`，不能 commit，也不能寫進前端。之後換成正式商店時，`ECPAY_ENV` 改成 `production`，並換成自己商店的值；正式環境用測試商店代號時，後端會直接啟動失敗。
- `ECPAY_ENV=stage` 時，贊助頁標題下方會顯示「目前為測試金流，不會實際扣款。」；改成 `production` 後自動消失。

## 新增頁面（路由）

前端用 React Router，路由會**自動收集**，新增頁面不用改 `client/src/App.tsx`：

1. 在自己的功能資料夾建立 `routes.tsx`，例如 `client/src/features/characters/routes.tsx`
2. 用 `export default` 匯出路由陣列：

```tsx
import type { RouteObject } from 'react-router';
import CharactersPage from './CharactersPage';

export default [{ path: '/characters', element: <CharactersPage /> }] satisfies RouteObject[];
```

- 頁面上方要有導覽列的話，在頁面元件裡放 `<TopNav />`（`client/src/components/TopNav.tsx`）。
- 頁面之間的連結用 `<Link to="/...">`，程式裡跳頁用 `useNavigate()`（都從 `react-router` 匯入），不要用 `<a href>`，否則會整頁重新載入。
- 沒有任何頁面認領的網址，會顯示 404 頁（`client/src/features/not-found/NotFoundPage.tsx`）。
- 兩個功能宣告同一個網址時，開發中主控台會出現警告。

### 導覽列的返回鍵

全站統一規則（團隊決定）：

- 在某個區塊的**子畫面**（例如編輯角色卡、劇本詳細資訊、新增表單）時，返回鍵回到**該區塊的總覽**。
- 已經在總覽時，返回鍵回到**上一頁**；直接貼網址開的頁面沒有上一頁，就回首頁。
- 首頁不顯示返回鍵。

子畫面如果沒有自己的網址（只用 state 切換），請在子畫面時傳 `onBack` 給 `TopNav`，在總覽時不要傳：

```tsx
<TopNav onBack={tab !== 'roster' ? () => setTab('roster') : undefined} />
```

## 登入狀態

- 首頁 `/`、登入頁 `/login`、忘記密碼頁 `/forgot-password`、教學與資源頁 `/resources`、劇本分享連結以外都需要登入；未登入會被導向 `/login?redirect=<原本的頁面>`。
- **api 模式**：登入狀態存在 `sid` cookie，前端用 `GET /api/v1/auth/me` 確認身分。
- **mock 模式**：用假的開關，預設是已登入。網址加 `?auth=out` 變成未登入、`?auth=in` 變回已登入（會記在瀏覽器，重新整理後仍有效）。
- 程式裡用 `client/src/auth/session.ts`：
  - `useSignedIn()`：讀登入狀態
  - `useSessionReady()`：api 模式確認完身分前是 `false`，可以用來避免畫面閃一下
  - `signIn()`／`signOut()`：切換登入狀態
  - `loginPath(from)`：產生登入頁網址，登入後會回到 `from`
- 後端取得目前使用者一律用 `server/src/currentUser.ts` 的 `getCurrentUserId(req)`，見 [AGENTS.md 12.6](../AGENTS.md)。

## 建置

```bash
npm run build
```

依序建置 `shared` → `server` → `client`。

## 正式站部署（Render）

設定檔都在 `deploy/production/`，和測試網站分開，不含測試帳號、測試劇本。

1. 在 Render 選 **New → Blueprint**，選這個 repo，分支選 `main`，Blueprint Path 填 `deploy/production/render.yaml`。
2. 建立前確認網站名稱（會變成網址）和費用。資料庫、硬碟和 `DATABASE_URL` 會自動設好。
3. 到網站的 **Environment** 頁填需要的環境變數，金鑰不要貼在群組或 commit：

| 環境變數                                     | 什麼時候要填                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `DISCORD_CLIENT_ID`、`DISCORD_CLIENT_SECRET` | 開放 Discord 登入。回呼網址登記 `<網站網址>/api/v1/auth/discord/callback`                     |
| `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`   | 開放 Google 登入。回呼網址登記 `<網站網址>/api/v1/auth/google/callback`                       |
| `RESEND_API_KEY`、`MAIL_FROM`                | 開放 Email 註冊和忘記密碼，要先在 Resend 驗證自己的網域。沒填時這兩個功能會回「無法寄送」                                   |
| `APP_URL`                                    | 使用自己的網域，或啟動時顯示「APP_URL 要填正式站的 https 網址」。平常自動使用 Render 給的網址 |

綠界（`ECPAY_*`、`PUBLIC_API_URL`）沒填時，贊助會顯示金流尚未設定，其他功能照常。

4. 部署完成後，先登入網站一次，再到 Render 的 **Shell** 設定第一個管理員：

```bash
node deploy/production/set-admin.mjs <信箱>           # 設成管理員
node deploy/production/set-admin.mjs <信箱> --revoke  # 撤銷
```

- 之後更新：合併到 `main` 後，在 Render 按 **Manual Deploy → Deploy latest commit**。資料表會自動更新，更新時網站會中斷一小段時間。
- 測試資料（`npm run db:seed`）只能寫進自己電腦的資料庫；連到其他主機或正式環境時會停下來。

## 程式碼檢查與排版

```bash
npm run lint          # ESLint 檢查 client / server / shared，Stylelint 檢查 client 的 CSS
npm run format        # Prettier 自動排版
npm run format:check  # 只檢查排版，不改檔（適合送 PR 前跑）
```

- 設定檔在 repo 根目錄：`eslint.config.js`、`.stylelintrc.json`、`.prettierrc.json`、`.prettierignore`。
- 排版交給 Prettier（單引號、每行 100 字），ESLint 只管程式邏輯，兩者不衝突。
- 建議在 VS Code 安裝 ESLint 與 Prettier 擴充套件，並開啟「存檔時自動排版」。

## 設計變數（顏色、字型、圓角）

- 全站的顏色、字型、圓角定義在 `client/src/styles/tokens.css`，已在 `main.tsx` 全域引入。
- 寫樣式時一律用變數，例如 `background: var(--color-bg-panel);`、`border-radius: var(--radius-card);`。
- **不要寫死色碼**：`tokens.css` 以外的 TS/TSX 或 CSS 出現 `#fff` 這類色碼，`npm run lint` 會報錯。
- 需要新的顏色時，請開 PR 修改 `tokens.css`，不要在自己的檔案另外定義。

## 共用確認視窗（ConfirmDialog）

刪除、確定離開、確定修改等「要使用者再按一次確認」的地方，一律用 `client/src/components/ConfirmDialog.tsx`，不要自己再做一個。

### 怎麼呼叫

1. 在頁面元件裡用一個 state 記住「視窗開著沒」，例如 `const [confirmingDelete, setConfirmingDelete] = useState(false)`。
2. 按下按鈕時只把 state 設成 `true`，**不要**直接執行刪除。
3. 在 JSX 裡用條件渲染放 `<ConfirmDialog>`：`onConfirm` 做真正的動作，`onCancel` 把 state 設回 `false`。
4. 動作成功後由頁面自己關掉視窗；失敗時把錯誤訊息傳給 `error`，視窗會留著讓使用者重試。

元件本身不管「什麼時候顯示」，也不會自己關閉，只負責畫面、Esc／點外面取消、打開時把焦點放在「取消」。

### 參數

| 參數           | 必填 | 說明                                         |
| -------------- | ---- | -------------------------------------------- |
| `title`        | 是   | 標題，通常是問句，例如「確定離開？」         |
| `confirmLabel` | 是   | 確認按鈕文字，例如「確定刪除」               |
| `onConfirm`    | 是   | 按確認時執行                                 |
| `onCancel`     | 是   | 按取消、Esc、點視窗外面時執行                |
| `children`     | 否   | 說明文字，放在標籤中間                       |
| `cancelLabel`  | 否   | 取消按鈕文字，預設「取消」                   |
| `error`        | 否   | 有值時在說明下方顯示錯誤，視窗不關閉         |
| `busy`         | 否   | 處理中：兩個按鈕停用、Esc 與點外面無效       |
| `busyLabel`    | 否   | `busy` 時確認按鈕顯示的文字，預設「處理中…」 |

### 範例一：刪除（失敗時顯示錯誤）

```tsx
import { useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog';

function ScriptActions({ script, onDeleted }: { script: Script; onDeleted: () => void }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const remove = async () => {
    try {
      await deleteScript(script.id);
      setConfirmingDelete(false);
      onDeleted();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '刪除失敗');
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setDeleteError('');
          setConfirmingDelete(true);
        }}
      >
        刪除劇本
      </button>

      {confirmingDelete && (
        <ConfirmDialog
          title={`刪除「${script.title}」？`}
          confirmLabel="確定刪除"
          onConfirm={() => void remove()}
          onCancel={() => setConfirmingDelete(false)}
          error={deleteError || undefined}
        >
          劇本的所有資料都會刪除，無法復原。
        </ConfirmDialog>
      )}
    </>
  );
}
```

### 範例二：存檔（處理中停用按鈕）

```tsx
const [confirmingSave, setConfirmingSave] = useState(false);
const [saving, setSaving] = useState(false);
const [saveError, setSaveError] = useState('');

const save = async () => {
  setSaving(true);
  setSaveError('');
  try {
    await saveScript(draft);
    setConfirmingSave(false);
  } catch {
    setSaveError('存檔失敗，請再試一次。');
  } finally {
    setSaving(false);
  }
};

return (
  <>
    <button type="button" onClick={() => setConfirmingSave(true)}>
      確定修改
    </button>

    {confirmingSave && (
      <ConfirmDialog
        title="確定修改？"
        confirmLabel="確定修改"
        onConfirm={() => void save()}
        onCancel={() => setConfirmingSave(false)}
        busy={saving}
        busyLabel="存檔中…"
        error={saveError || undefined}
      >
        修改會儲存並回到列表。
      </ConfirmDialog>
    )}
  </>
);
```

### 範例三：有未存修改時，離開前確認

導覽列連結、瀏覽器上一頁用 React Router 的 `useBlocker` 擋下；導覽列返回鍵用 `TopNav` 的 `onBack`（見「導覽列的返回鍵」）。

```tsx
import { useBlocker } from 'react-router';

const blocker = useBlocker(dirty); // 有未存的修改才擋

return (
  <>
    {/* …頁面內容… */}

    {blocker.state === 'blocked' && (
      <ConfirmDialog
        title="確定離開？"
        confirmLabel="確定離開"
        onConfirm={() => blocker.proceed()}
        onCancel={() => blocker.reset()}
      >
        這次的修改還沒儲存，離開後不會保存。
      </ConfirmDialog>
    )}
  </>
);
```

完整的實際用法可以參考角色卡 `client/src/features/characters/CharactersPage.tsx`（刪除、確定修改、確定離開三種都有）。

### 注意

- 只要「再按一次確認」都用這個元件，不要用瀏覽器的 `window.confirm()`，也不要自己再寫一個視窗。
- 不要在 `onConfirm` 裡無條件關掉視窗：失敗時要留著並顯示 `error`。
- 視窗文字照「標題問句＋一句後果說明＋動作按鈕」的格式，例如「刪除「…」？／無法復原。／確定刪除」。
- 關掉分頁或重新整理不會經過這個視窗（瀏覽器限制）。
