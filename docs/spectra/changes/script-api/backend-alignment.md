# 共用規格對齊：第一批 API 版本前綴

依使用者確認已定案的 docs/planning/backend-shared-spec.md 執行。

## 本批

功能路由改成 /api/v1/scripts 與 /api/v1/script-images，健康檢查仍是 /api/health。
列表、單份、新增、更新、刪除、收藏、圖片上傳／讀取及 Location 同步使用新前綴。
前端資料層同步修改，畫面的 /scripts 路由不變；Vite /api 代理仍可使用。
舊 /api/scripts、/api/script-images 不保留寫入路由。
先前資料庫保存的舊圖片相對路徑，在 API 回傳摘要與完整內容時轉成新前綴。
只處理 coverUrl、場景及 NPC imageUrl；不改正文、外部網址或原始資料庫內容。
之後保存劇本會自然保存新圖片參照；圖片資料夾、固定使用者 ID 暫不變。
手動測試指令的 API URL 請改用 /api/v1；舊文件中的無版本 URL 為先前階段紀錄，以本文件為準。
本批無 schema 或遷移修改，不執行 migrate reset。

## 待下一批與共用組整合

- server/src/scripts/ 目錄整理及 index.ts 單一路由掛載。
- shared/src/scripts.ts 回傳型別與明確序列化。
- 共用 db、currentUser/requireAuth、errors/errorHandler 接線；不在劇本組重建共用模組。
- 無效 UUID／非本人私人資料改回 404。
- pageSize 查詢參數支援。
- Ling 審查後加入 deletedAt 軟刪除、snake_case 映射及 timestamptz 遷移。
- 正式登入與帳號刪除聯動。

因此本批不是「已完全符合共用規格」，仍使用之前明確啟用的本機模式。

## 驗收

第七位乘客的列表、編輯讀取、保存、收藏及已上傳封面／場景／NPC 圖片仍正常。
新上傳回傳 /api/v1/script-images/…；/api/health 正常。
測試：node --import tsx --test tests/script-v1.test.mjs tests/script-image-api.test.mjs tests/script-api-http.test.mjs tests/script-fields.test.mjs tests/script-favorites-api.test.mjs
