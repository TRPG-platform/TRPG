# 另外 4 本測試用劇本

> 給組員測試網站用，目前只放在測試網站的 GM 帳號裡。故事、人物、圖片都是自己做的。
> 《第七位乘客》見 [test-script-seventh-passenger.md](test-script-seventh-passenger.md)。

| 劇本 | 類型 | 玩家（不含 GM） | 時間 | 場景 | NPC | 內容 |
|---|---|---|---|---|---|---|
| 停鐘旅館 | 調查劇本 | 3–5 人 | 3–5 小時 | 8 | 8 | `tests/fixtures/stopped-clock-inn.json` |
| 第十三號教室 | 調查劇本 | 4–6 人 | 3–4 小時 | 8 | 8 | `tests/fixtures/classroom-thirteen.json` |
| 雪山觀測站 | 冒險劇本 | 5–8 人 | 4–6 小時 | 8 | 9 | `tests/fixtures/snow-station.json` |
| 末班地下鐵 | 冒險劇本 | 6–10 人 | 4–6 小時 | 8 | 10 | `tests/fixtures/last-metro.json` |

- 每本 4 章，每章 2 個場景，每個場景 5 個調查處。場景都有分到正確的章節。
- 故事真相、朗讀文字、檢定結果和結局寫在各章節的內容裡，在劇本編輯頁可以直接看。
- 圖片在 `docs/testing/test-script-<劇本代號>/`，劇本裡用固定版本的網址，重新部署不會消失。
- 測試網站啟動時，`deploy/team-test/seed.mjs` 只會補上缺少的劇本，不會蓋掉已經改過的內容。
