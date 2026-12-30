# 本機圖片上傳

沿用本機 API 開關及固定使用者模式，尚非正式登入。
不新增套件，POST /api/v1/script-images/cover 或 /entry 接收 application/octet-stream 原始圖片位元組。
封面 JPG/PNG 上限 5 MB；場景、調查處與 NPC JPG/PNG/WebP 上限 2 MB，沿用目前元件限制。NPC 圖片上傳前，前端會先等比例縮到最長邊 960px 並轉成 WebP（Safari 不能輸出 WebP，只縮小尺寸），減少玩家的下載量；轉完沒有比較小時用原檔。場景、調查處和封面不縮小。
伺服器檢查實際檔頭與基本結構，不只信任檔名或 Content-Type；此檢查不是完整解碼或重新編碼。
正式整合前仍需評估完整解碼、像素上限、配額與速率限制。

伺服器產生 UUID 檔名，依使用者雜湊分目錄保存至 server/uploads/script-images/。
程式原始碼與圖片資料分開；uploads 已排除 Git。圖片檔需要獨立備份與正式儲存服務整合。
201 回傳 { url }，GET 相同 URL 讀取圖片並設定 nosniff，其他使用者的資料夾不可讀取。
URL 只在目前本機後端有效，與固定使用者 ID 綁定。之後接正式帳號需處理檔案歸屬遷移。
原先第七位乘客的 GitHub 原圖 URL 保留，不強制下載或轉存。

前端 api 模式場景及 NPC 直接上傳後保存 URL，mock 模式仍走 IndexedDB。
封面 api 模式上傳後保存 URL，mock 模式沿用 data URL。
上傳過程阻止保存與編輯，失敗保留舊圖。新圖上傳成功仍需按保存才更新劇本參照。
未保存就離頁或移除圖片只移除參照，不立刻刪除檔案，避免誤刪共用圖片。
未引用檔案的清理、刪除劇本的圖片回收與跨帳號分享權限尚待整合，不視為已完成。
舊 IndexedDB 圖片未自動搬移，api 模式仍拒絕保存 script-image:/blob:/data: 參照；須重新上傳。

測試：node --import tsx --test tests/script-image-api.test.mjs
自動測試使用微型 PNG 檢查傳輸及檔案隔離；畫面驗收使用第七位乘客圖片。
