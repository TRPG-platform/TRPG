# 素材來源與授權

記錄網站用到的字型、音樂等第三方素材。新增素材時，在這裡補一列：名稱、作者、來源網址、授權、用在哪裡、檔案位置或載入方式。

> **免責聲明**：本文件不是法律意見，授權內容依撰寫日期（2026-12-22）查到的資料整理。授權條款可能變動，正式上線前請以授權原文為準。

## 字型

字型都從 Google Fonts 載入，repo 裡沒有字型檔。

| 字型 | 作者／著作權人 | 授權 | 用在哪裡 | 載入位置 |
| --- | --- | --- | --- | --- |
| Noto Sans TC | Google、Adobe | [SIL Open Font License 1.1](https://openfontlicense.org/) | 全站內文（`--font-body`） | `client/index.html` |
| Noto Serif TC | Google、Adobe | SIL Open Font License 1.1 | 全站標題（`--font-heading`）、角色數值板 | `client/index.html`、`client/src/features/characters/CharactersPage.css` |
| LXGW WenKai TC（霞鶩文楷 TC） | LXGW WenKai Project Authors | SIL Open Font License 1.1 | 角色數值板的手寫字（`--font-hand`） | `client/src/features/characters/CharactersPage.css` |
| Special Elite | Astigmatic（AOETI） | [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) | 角色數值板的打字機字（`--font-type`） | `client/src/features/characters/CharactersPage.css` |

- 這四種字型的授權都允許商業使用，網頁使用不需要在畫面上標示作者。
- 如果之後要把字型檔放進 repo 自己提供，或修改字型，要一起附上授權檔。修改過的字型如果採用 SIL Open Font License，不能沿用原本的字型名稱。
- 備用字型（PingFang TC、Microsoft JhengHei、PMingLiU）是使用者電腦內建的字型，網站只寫了名稱，沒有提供字型檔。

## 音樂

| 曲目 | 作者 | 來源 | 授權 | 用在哪裡 | 檔案 |
| --- | --- | --- | --- | --- | --- |
| [Fabulous Slow Mysterious Piano (Cinematic, Ambient, Soundtrack)](https://pixabay.com/music/modern-classical-fabulous-slow-mysterious-piano-cinematic-ambient-soundtrack-231622/) | [Ashot_Danielyan](https://pixabay.com/users/ashot_danielyan-27049680/) | Pixabay | [Pixabay Content License](https://pixabay.com/service/license-summary/) | 遊戲外頁面的背景音樂 | `client/public/audio/background-music.mp3` |

- 曲長 2:21，2024-08-13 上傳到 Pixabay。
- 2026-12-05 選定曲目，2026-12-06 從 Pixabay 下載，2026-12-07 把檔案加進 repo（commit `28c5cb7`）。
- 2026-12-30 從原檔（256 kbps，4.5 MB）重新壓成 96 kbps（1.7 MB），減少下載量；曲子內容沒有剪輯。
- Pixabay Content License 允許商業使用，不需要標示作者。
- 禁止事項：不能把素材原封不動地單獨散布或販售（standalone）；不能把素材當作商標或品牌使用；不能用在違法或不道德的用途。
- 曲目頁標示「Content ID Registered」：這首曲子登記了 YouTube 等平台的 Content ID 版權比對。如果有人錄下或直播網站畫面（含背景音樂）上傳到 YouTube 等平台，影片可能被自動標記版權。

### 待補

- [ ] （建議）把曲目頁存進網路時光機（<https://web.archive.org/save>），把產生的備份連結補在這裡，當作第三方的時間證明。

### 授權截圖

2026-12-22 上午 09:57 截圖，畫面含網址列與系統時間。不是下載當天拍的，只能證明到這天為止的授權內容。

- [曲目頁](credits/pixabay-231622-track-2026-12-22.png)：曲名、作者、「Free for use under the Pixabay Content License」、「Content ID Registered」。
- [Pixabay 授權摘要頁](credits/pixabay-license-summary-2026-12-22.png)（`pixabay.com/service/license-summary/`）：允許與禁止的用途。

### 正式上線前要處理

- [ ] **原始 mp3 在公開 repo 裡**：`TRPG-platform/TRPG` 是公開的，任何人都能直接下載這個 mp3。檔案沒有經過加工，可能被視為授權禁止的「單獨散布」。可以考慮把 repo 改成私有，或不把 mp3 放進 repo、部署時另外放上去。要怎麼處理【待討論】。

## 圖片

| 圖片 | 作者 | 來源 | 授權 | 用在哪裡 | 檔案 |
| --- | --- | --- | --- | --- | --- |
| 範例角色立繪（5 張） | Ling（用 AI 生成） | ChatGPT（OpenAI） | [OpenAI 使用條款](https://openai.com/policies/terms-of-use/) | 「使用範例角色」視窗、領取後的角色肖像 | `client/src/features/characters/example-portraits/` |

- 這五張是 AI 生成的圖片，不是手繪，也不是素材網站的圖。
- 2026-12-30 由 Ling 提供，縮成高 480px 後放進 repo。

### 正式上線前要處理

- [ ] 確認 OpenAI 使用條款目前對生成圖片的規定（能不能商業使用、要不要標示 AI 生成），把確認日期補在這裡。

## 範例劇本

新帳號的劇本庫會自動加入這兩本（#362）。

| 劇本 | 文字 | 圖片 | 用在哪裡 | 檔案 |
| --- | --- | --- | --- | --- |
| 末班站的失物招領 | ChatGPT 產生 | ChatGPT 產生，9 張 | 新帳號的範例劇本 | `server/assets/sample-scripts.json` |
| 白雪之下 | ChatGPT 產生 | ChatGPT 產生，8 張 | 新帳號的範例劇本 | `server/assets/sample-scripts.json` |

- 2026-12-30 把圖片從約 13.2 MB 壓縮到約 2.7 MB，再把劇本包加進 repo。
- 要更換內容時，用同樣格式的劇本包取代這個檔案；圖片合計不能超過 4 MB（有測試檢查），因為每個新帳號都會存一份。

## 其他

- 遊戲規則內容（例如百分骰規則）的授權，見 [`docs/guidelines/trpg-web-development.md` 第 2 節](guidelines/trpg-web-development.md#2-規則系統與內容授權)。
