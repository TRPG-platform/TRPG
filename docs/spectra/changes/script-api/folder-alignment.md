# 後端劇本資料夾整理

將劇本組五個模組移入 server/src/scripts/：script-api、script-fields、script-image-api、script-image-url、script-validation。
更新 index.ts、Prisma 產物的相對匯入及六份測試的來源路徑。
API v1、圖片儲存位置、身分、錯誤處理與資料庫皆沿用前一批行為。
沒有更動共用 db.ts、errors.ts、currentUser.ts，沒有執行遷移。
此步只完成資料夾要求；index.ts 單行掛載、共用登入、共用錯誤及 shared 回傳型別尚待後續整合。

驗證後端 TypeScript、受影響檔案 ESLint 及原有路由／驗證／圖片測試。
本機畫面以第七位乘客確認讀取、保存、收藏與圖片正常。
