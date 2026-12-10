# 共用劇本交換型別與回傳白名單

新增 shared/src/scripts.ts，提供 ScriptApiSummary、ScriptApiDetail、ScriptApiList、ScriptApiFavorites、ScriptApiWrite 及章節、場景、調查處、NPC、PL 行動的內容型別。
保留原 models.ts 的 Script 供其他功能漸進整合，不直接破壞既有模型使用處。
後端 script-serializer.ts 明確選取可回傳欄位，禁止展開 Prisma 原始物件。
摘要不含 content；完整資料只回傳已定義的正文欄位，不傳資料表內部或額外屬性。
時間明確轉成 ISO 8601 字串，in_progress 轉成 API 的 in-progress。
前端移除自己的 ApiScript 定義，改用 shared 匯出的 API 型別。
圖片網址相容轉換沿用前一批行為。
目前 request 輸入仍由 runtime 驗證負責；TypeScript 型別不能代替請求驗證。

shared 修改後必須先 build：npm run build -w shared，再執行完整 build。
測試替身補上真實 Prisma 會回傳的預設欄位及 Date，維持 API 路由測試的行為斷言。
不更動資料庫、共用登入或錯誤處理；這些仍是後續批次。
