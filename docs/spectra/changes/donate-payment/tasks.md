## 1. 後端票

- [ ] 1.1 先問 Ling 並取得同意後，在 `schema.prisma` 新增「贊助」段落：照「資料表」加上 `Donation`、`DonationStatus`，`User` 加反向欄位；執行 `db:migrate` 產生 migration，最後加上金額的 CHECK 和註解；`server/.env.example` 照「設定與環境切換」補上綠界測試值；驗證：migration 套用後，插入 amount 5 的資料被 CHECK 擋下
- [ ] 1.2 在 `server/src/donations/` 依「自己用 crypto 算 CheckMacValue，不裝 SDK」實作產生與驗證檢查碼；驗證：用綠界文件的範例參數算出和文件相同的 CheckMacValue，改動任一參數後驗證失敗 [after: 1.1]
- [ ] 1.3 依「訂單編號另開欄位」「金額由後端決定」實作 `POST /api/v1/donations`，並在 `server/src/index.ts` 加一行掛路由；驗證：未登入回 401，amount 9、1000、50.5 回 400，100 回 201，且 `fields` 的 `TotalAmount` 是 100、`MerchantTradeNo` 為 20 個英數字；綠界設定不齊時回 503 [after: 1.2]
- [ ] 1.4 依「只相信伺服器之間的通知，同一筆只處理一次」實作 `POST /api/v1/donations/ecpay/notify`；驗證：notification outcomes 範例表的六列全部符合，重送後 `paidAt` 不變 [after: 1.3]
- [ ] 1.5 依「付款結果頁經後端轉址」「贊助紀錄只列付款成功的」實作 `POST /api/v1/donations/ecpay/return`、`GET /api/v1/donations/:id`、`GET /api/v1/donations`；驗證：return 回 303 並轉到 `APP_URL/donate/result/:id`；查別人的訂單回 404；列表只有自己 `paid` 的訂單，並依付款時間新到舊排列 [after: 1.3]

## 2. 前端票（先用假資料）

- [ ] 2.1 先問人並取得同意後，在 `shared/` 新增贊助的共用型別；在 `client/src/data/` 新增建立訂單、查訂單、列紀錄的讀取函式，假資料放 `mock.ts`；驗證：`VITE_DATA_SOURCE=mock` 時三個函式都有回傳
- [ ] 2.2 贊助頁：啟用前往付款，加上 10–999 的範圍與 custom amounts 範例表的提示，按下後顯示「前往付款中…」並送出綠界表單；加上「我的贊助紀錄」連結；設定不齊時顯示「金流尚未設定，目前無法付款。」；驗證：手動走過 custom amounts 範例表六列，mock 模式按下後送出表單 [after: 2.1]
- [ ] 2.3 新增 `/donate/result/:id` 付款結果頁：成功、失敗、處理中（每 3 秒重查，最多 10 次）、找不到；驗證：mock 模式切換四種狀態都顯示正確文字 [after: 2.1]
- [ ] 2.4 新增 `/donate/history` 贊助紀錄頁，包含空狀態；驗證：mock 模式下依付款時間新到舊排列，沒有資料時顯示「還沒有贊助紀錄。」；1280×720 與窄螢幕都沒有橫向捲動 [after: 2.1]

## 3. 串接票

- [ ] 3.1 前端改接 API，用綠界測試環境和 ngrok 走完一次付款；驗證：`VITE_DATA_SOURCE=api` 時，用測試卡號付 NT$ 300 後，結果頁顯示成功，紀錄頁出現這一筆；在綠界付款頁按取消後，紀錄頁沒有這一筆；Chrome 測過、Safari 待驗證 [after: 1.4, 1.5, 2.2, 2.3, 2.4]
- [ ] 3.2 更新教學頁「贊助章魚燒」段落和 README，說明本機怎麼設定綠界測試值與 ngrok；驗證：照 README 從頭設定一次就能收到通知 [after: 3.1]
