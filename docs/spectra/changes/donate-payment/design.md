## Context

依據〈Takoyaki 贊助金流討論事項〉（2026-12-03）的決定：真的收錢、綠界 ECPay、只做信用卡、預設 NT$ 100／300／500 加自訂 NT$ 10–999、一定要登入、要有贊助紀錄、本機用 ngrok 收通知、不新增套件、等資料庫定案後再做。資料庫已在 2026-12-05 定案（PostgreSQL + Prisma 7.10.1），命名照 AGENTS.md 第 12 節。

付款分成三方、六步：

1. 使用者在贊助頁按「前往付款」，前端呼叫 `POST /api/v1/donations`。
2. 後端建立 `pending` 訂單，回傳綠界付款頁網址和已簽好檢查碼的表單欄位。
3. 前端用這些欄位送出表單，瀏覽器整頁換到綠界付款頁，使用者輸入信用卡。
4. 綠界從它的伺服器打到後端的通知網址（ReturnURL），後端驗證後把訂單改成 `paid` 或 `failed`。
5. 綠界把瀏覽器導回後端的導回網址（OrderResultURL），後端再轉到前端的付款結果頁。
6. 結果頁向後端查詢訂單狀態並顯示。

第 4 步是綠界直接連到後端，所以後端要有外部連得到的網址；只在 localhost 跑會收不到通知。

## Design Source

付款結果頁和贊助紀錄頁沒有設計稿，沿用贊助頁 `donate__panel` 的卡片樣式和 `tokens.css` 的變數，不新增顏色。

## Goals / Non-Goals

**Goals:**

- 已登入的使用者可以用信用卡贊助，付款結果以綠界的伺服器通知為準。
- 開發和展示用綠界測試環境；真的收款時只換 `server/.env` 的設定。
- 使用者看得到自己付款成功的贊助紀錄。

**Non-Goals:**

- ATM、超商代碼等其他付款方式。
- 退款、電子發票、收據（真的收款前另外決定由誰處理）。
- 訪客贊助、公開的贊助者名單。
- 自動把沒付款的訂單標成過期。

## Decisions

### 用綠界全方位金流（AIO），只開信用卡

送給綠界的參數用 `ChoosePayment=Credit`、`EncryptType=1`（SHA256）、`PaymentType=aio`。測試環境的付款頁是 `https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5`，正式環境是 `https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5`，由設定決定用哪一個。

### 自己用 crypto 算 CheckMacValue，不裝 SDK

依開會結果（第 8 題 A），檢查碼用 Node.js 內建 `crypto` 自己寫：

1. 參數（不含 `CheckMacValue`）依名稱不分大小寫排序，組成 `HashKey=…&k1=v1&…&HashIV=…`。
2. 整串做 URL encode（照綠界的 .NET 規則：空白變 `+`，`-_.!*()` 不編碼），再轉小寫。
3. 算 SHA256，轉大寫。

驗證通知時用 `crypto.timingSafeEqual` 比對。這段程式要用綠界文件的範例參數測，算出的值要和文件上的完全一樣。

### 訂單編號另開欄位，不直接用 UUID

綠界的 `MerchantTradeNo` 最多 20 個英數字，UUID 有 36 個字元又含連字號，放不進去。所以 `Donation` 主鍵照規範用 UUID，另加一個 `tradeNo` 欄位：`TK` 加 18 個隨機的英數字（`crypto.randomBytes` 產生），設為唯一。

### 金額由後端決定

前端只送金額數字；後端檢查是 10–999 的整數，不在範圍內回 400。送給綠界的 `TotalAmount` 已經包含在檢查碼裡，使用者改不了。收到通知時，再核對 `TradeAmt` 和訂單金額、`MerchantID` 和設定是否一致。

### 只相信伺服器之間的通知，同一筆只處理一次

- `POST /api/v1/donations/ecpay/notify`（ReturnURL）：檢查碼錯誤時回 400，訂單不動。檢查碼正確時：`RtnCode=1` 把訂單改成 `paid`，寫入 `paidAt` 和綠界交易編號 `TradeNo`；其他值改成 `failed`。更新條件加上 `status: 'pending'`，所以重送的通知不會重複寫入。只要檢查碼正確，就回綠界要求的純文字 `1|OK`；不回的話，綠界會一直重送。
- 綠界後台「模擬付款」送來的通知帶 `SimulatePaid=1`。測試環境當成付款成功，正式環境只記 log、不改訂單。
- 這支 API 不需要登入，也不能要求登入（呼叫的是綠界的伺服器），請求內容用 `express.urlencoded`（Express 內建）解析。

### 付款結果頁經後端轉址

`OrderResultURL` 指向 `APP_URL` 底下的 `POST /api/v1/donations/ecpay/return`（開發時由 Vite 的 `/api` 轉給後端）。導回是使用者自己的瀏覽器，不用經過 ngrok；免費版 ngrok 對瀏覽器會先顯示警告頁，可能讓綠界 POST 過來的資料不見。後端用 `MerchantTradeNo` 找到訂單，然後 303 轉址到前端的 `/donate/result/:id`。這支 API 不改訂單狀態。之所以不直接讓綠界導回前端：綠界導回時用的是 POST，而 Vite 開發伺服器和前端路由只接受 GET；轉址後的 GET 是一般的整頁導覽，SameSite=Lax 的登入 cookie 也照常送出。

結果頁以 `GET /api/v1/donations/:id` 的狀態為準，網址上的參數一律不採信。狀態還是 `pending` 時顯示「處理中」，每 3 秒重查一次，最多 10 次。

### 贊助紀錄只列付款成功的

放棄付款的訂單會一直停在 `pending`，全部列出來會很亂。`GET /api/v1/donations` 只回傳自己 `paid` 的訂單，依付款時間新到舊排列。紀錄頁放在 `/donate/history`，從贊助頁的「我的贊助紀錄」連結進入。

### 刪除帳號時保留贊助紀錄

`Donation.userId` 連到 `User`，`onDelete: Restrict`。`User` 本身是軟刪除，所以刪除帳號時贊助紀錄會留下，符合 account-auth 寫的「贊助紀錄保留」。

### 設定與環境切換

`server/.env` 新增以下設定（`server/.env.example` 填綠界公開的測試值）：

| 變數 | 說明 |
|---|---|
| `ECPAY_ENV` | `stage` 或 `production`，決定用哪個付款頁網址 |
| `ECPAY_MERCHANT_ID` | 商店代號；測試環境是 `3002607` |
| `ECPAY_HASH_KEY`、`ECPAY_HASH_IV` | 算檢查碼用，只放後端 |
| `PUBLIC_API_URL` | 綠界連得到的後端網址（本機是自己的 ngrok 網址），用來組 ReturnURL；OrderResultURL 用 `APP_URL` |

沿用既有的 `APP_URL` 組結果頁網址。綠界設定沒有填齊時，建立訂單回 503「金流尚未設定」，其他功能照常運作；這樣沒有用 ngrok 的組員也能正常開發。`ECPAY_ENV=production` 卻用測試商店代號時，後端啟動直接報錯。

### 資料表

```prisma
// ===== 贊助 =====
model Donation {
  id              String         @id @default(uuid()) @db.Uuid
  userId          String         @map("user_id") @db.Uuid
  tradeNo         String         @unique @map("trade_no") @db.VarChar(20) // 送給綠界的 MerchantTradeNo
  amount          Int                                                      // 新台幣，10–999
  status          DonationStatus @default(pending)
  providerTradeNo String?        @map("provider_trade_no")                 // 綠界的 TradeNo
  paidAt          DateTime?      @map("paid_at") @db.Timestamptz(3)
  createdAt       DateTime       @default(now()) @map("created_at") @db.Timestamptz(3)
  user            User           @relation(fields: [userId], references: [id], onDelete: Restrict)

  @@index([userId, status, paidAt])
  @@map("donations")
}

enum DonationStatus {
  pending
  paid
  failed

  @@map("donation_status")
}
```

金額範圍另外在 migration 最後加 CHECK（`amount BETWEEN 10 AND 999`），並寫註解。`User` 要加反向欄位 `donations Donation[]`。

## Implementation Contract

- **行為**：已登入的使用者在 `/donate` 選金額、按「前往付款 NT$ N」，被導到綠界測試付款頁。用測試卡號付款後回到 `/donate/result/:id` 看到成功，`/donate/history` 出現這一筆。
- **API**：
  - `POST /api/v1/donations`：body `{ amount }`，需要登入，回 `201 { id, action, fields }`。
  - `GET /api/v1/donations`：需要登入，回自己 `paid` 的贊助。
  - `GET /api/v1/donations/config`：不用登入，回 `{ isTestMode }`；綠界設定齊全且 `ECPAY_ENV=stage` 時是 `true`，贊助頁顯示「目前為測試金流，不會實際扣款。」
  - `GET /api/v1/donations/:id`：需要登入，只能看自己的訂單，回 `{ id, amount, status, paidAt, createdAt }`。
  - `POST /api/v1/donations/ecpay/notify`：綠界通知，回純文字 `1|OK`。
  - `POST /api/v1/donations/ecpay/return`：綠界導回，303 轉到前端結果頁。
- **失敗模式**：未登入回 401；金額不是 10–999 的整數回 400，`fields.amount` 附錯誤訊息；查別人的或不存在的訂單一律回 404；綠界設定不齊回 503；通知的檢查碼錯誤回 400，訂單不動。錯誤一律丟 `ApiError`。
- **驗收**：
  - 檢查碼用綠界文件範例測，結果要和文件一致。
  - 通知處理要測：檢查碼錯誤、金額不符、重送兩次、`RtnCode` 不是 1、`SimulatePaid=1`（分測試和正式環境）。
  - 用綠界測試環境和 ngrok 手動走完一次付款。

## Open Questions

- 負責人和預計完成日（開會文件第 9 題還是空白）。
- `schema.prisma` 的「贊助」段落歸哪一組管。
- 測試工具還沒定（AGENTS.md 第 9 節【待討論】）。在那之前，檢查碼和通知處理先用手動腳本驗證，定案後補上自動化測試。
- 真的收款前的事項（申請個人賣家帳戶、錢進誰的帳戶、手續費、退款、部署），照開會文件的清單另外處理，不在這次範圍內。
