## Why

#90 已經做好贊助按鈕和贊助頁，但「前往付款」一直是停用的，app-shell 規格也寫明「接金流另開一個 change」。2026-12-03 開會（〈Takoyaki 贊助金流討論事項〉）已經決定用綠界收款，資料庫也在 2026-12-05 定案為 PostgreSQL + Prisma，可以開始實作。

## What Changes

- 贊助頁的「前往付款」改成可以按：後端建立訂單後，把使用者導到綠界付款頁，用信用卡付款。
- 自訂金額限制在 NT$ 10–999；預設金額維持 NT$ 100、300、500。
- 只有登入的使用者能贊助。
- 新增付款結果頁：付完導回來後，向後端查詢這筆訂單，顯示成功、失敗或處理中。
- 新增贊助紀錄頁：列出使用者自己付款成功的贊助。
- 後端接收綠界的付款通知，驗證檢查碼後更新訂單；同一筆通知只處理一次。
- 開發時用綠界測試環境（測試卡號，不會真的扣款）；之後真的收款時只換設定，不改程式。

## Capabilities

### New Capabilities

- `donation-payment`: 建立贊助訂單、導到綠界付款、接收付款通知、付款結果頁、贊助紀錄。

### Modified Capabilities

- `app-shell`: Donate button 這條需求不再要求「前往付款」停用，改成限制自訂金額範圍並交給 donation-payment 處理付款。

## Impact

- Affected specs: donation-payment（新增）、app-shell（修改 Donate button）
- Affected code:
  - New: `server/src/donations/`（建立訂單、綠界檢查碼、通知與導回處理）
  - New: `client/src/features/donate/` 的付款結果頁、贊助紀錄頁，`client/src/data/` 的贊助資料讀取函式
  - Modified: `client/src/features/donate/DonatePage.tsx`（啟用前往付款、金額範圍）
  - Modified: `server/src/index.ts`（加一行掛 `/api/v1/donations`）
  - Modified（要先問人）: `server/prisma/schema.prisma` 新增「贊助」段落與 `Donation` model，`User` 加反向欄位；`server/.env.example` 新增綠界設定；`shared/` 新增贊助的共用型別
- Dependencies: account-auth（登入身分、刪除帳號時保留贊助紀錄）、project-foundation（app-shell、資料存取層）。
- 不新增 npm 套件。
