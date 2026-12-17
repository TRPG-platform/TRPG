# 章魚燒 Loading 頁

## 範圍

- 沿用 Figma `742:2285` 的深色畫面與 `742:2290` 章魚燒原圖，原圖保留於本機資產，不依賴暫時 Figma 網址。
- 遮掉原圖的三道靜態煙霧，改以新繪的白色波浪形色塊（兩端尖細、中央較寬，依參考圖調整）製作上升、彎曲、擴散與淡出動畫；紙盒和章魚燒本體保持不動。
- 20 句文案依需求順序每 3000 ms 更換一句，60 秒一輪後循環；每句句尾三個點依序出現。
- 移除元件會清除計時器與可見性監聽；切回分頁時依經過時間校正文案。
- 使用 `prefers-reduced-motion` 停止煙霧與點點動畫，仍提供完整文字。
- 不加導覽列、按鈕或進度百分比；窄螢幕文字可換行，不水平捲動。

## 使用

`client/src/features/loading/LoadingPage.tsx` 為可重用元件，可由實際非同步流程控制掛載／卸載，不會為了輪播文案延長載入時間。本次先提供 `/loading` 預覽路由（沿用專案登入保護），尚未取代其他組既有非同步狀態。

`/loading-preview.html` 為免登入獨立預覽，與 React 元件共用同一份產生的 markup、CSS、原圖與文案。更新元件後執行 `node tools/build-loading-preview.mjs` 重新產生。

設計參考：https://www.figma.com/design/x6ouzHCErrn0wFEuoL5nBD/Untitled?node-id=742-2285

## 驗證

- TypeScript、前端 production build、lint 通過。
- 文案測試確認 3000ms 邊界、20句順序及60秒循環；通過。
- 原圖為778×540、63846 bytes，使用同一圖層的本機匯出檔；單一 image callsite 保留原圖本體並遮去舊煙霧；三道新 SVG 封閉波浪形色塊以不同相位循環。
- 預覽HTML與原圖HTTP回應皆200，沒有暫時Figma資產網址。
- Windows瀏覽器操作工具無法可靠辨識目前網址而停止，尚未完成目視動畫與窄螢幕驗收。
