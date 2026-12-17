## Context

訊息、擲骰紀錄、備忘錄都已經存在資料庫，而且都有時間，所以團錄可以直接從現有資料產生。需要注意的現況：

- 房間結束後，後端仍允許成員讀取（`requireMember` 只擋寫入），但遊戲房畫面只剩「房間已結束。」，首頁「近期開團」也只列跑團中的房間。
- 房間結束後，GM 和玩家都會跳到遊玩結束頁 `/game-end`（#223），不會看到「房間已結束。」畫面。
- HP／SAN 的變動和場景切換只存最新值，沒有歷史紀錄。
- 2026-12-06 開會決定 GM 看不到別人之間的私訊，和開發注意事項第 8 節「GM 匯出可以包含全部內容」不一致。

2026-12-16 Ling 決定：做團錄匯出，不做可以匯入的存檔；GM 不能匯出別人的私訊；別人的暗骰只有 GM 的團錄有結果；入口放在遊戲房內和「房間已結束。」畫面，結束劇本的視窗也要提醒。

2026-12-17 Ling 決定：#223 合併後「房間已結束。」畫面不再出現，匯出改放到遊玩結束頁；結束劇本的視窗拿掉匯出；結束頁拿掉導覽列，加上「返回首頁」「匯出團錄」兩顆按鈕。

## Design Source

匯出視窗和按鈕沒有設計稿，沿用 `ConfirmDialog.css` 的視窗樣式、遊戲房 `game-room__panel` 的面板樣式和 `tokens.css` 的變數，不新增顏色。

## Goals / Non-Goals

**Goals:**

- GM 和玩家在跑團中或結束後，都能下載一份離線可讀的團錄。
- 團錄只包含匯出者本來就看得到的內容，由後端過濾。

**Non-Goals:**

- 可以匯入或還原進度的存檔、GM 回復到之前的存檔點。
- HP／SAN 變動過程、場景切換過程（目前沒有存這些歷史）。
- 把圖片放進團錄（第一版只標示「［圖片］」）。
- 「歷史跑團」列表，以及從首頁找回已結束的房間。
- 純文字、Excel 等其他格式，以及直接產生 PDF（可以打開 HTML 後用瀏覽器列印成 PDF）。

## Decisions

### 後端過濾，前端產生檔案

新增 `GET /api/v1/rooms/:roomCode/session-log`，一次回傳過濾好的資料，前端組成 HTML 後下載（`URL.createObjectURL` 加 `<a download>`，和角色卡匯出 Excel 一樣）。

- 不在前端逐頁呼叫現有的訊息和擲骰 API：每次最多 50 筆，長團要呼叫很多次，中途失敗會得到不完整的團錄。
- 不在後端產生 HTML：時間要用使用者的時區顯示，由瀏覽器處理最簡單。

### 權限沿用現有規則

| 內容 | 玩家的團錄 | GM 的團錄 |
|---|---|---|
| 主要頻道、線索、場外 | 全部 | 全部 |
| 私訊 | 自己參與的 | 自己參與的 |
| 公開擲骰 | 全部 | 全部 |
| 自己的暗骰 | 有結果 | 有結果 |
| 別人的暗骰 | 只有誰、什麼時候 | 有結果 |
| 備忘錄 | 自己的 | 自己的 |

私訊在資料庫查詢就限制寄件人或收件人是自己，再用 `canSeeMessage` 檢查一次；暗骰沿用 `routes/dice.ts` 的 `viewRoll`，不另外寫一份規則。已刪除的訊息不查出來。

### 場外、私訊、備忘錄預設不勾選

團錄常會分享給別人，這三種內容預設不放進去。有勾選才送 `include` 參數，後端沒收到就不查、不回傳。

GM 的團錄含有所有暗骰的結果，所以 GM 的匯出視窗要提醒「這份團錄包含暗骰結果，分享給玩家前請留意。」

### 名字由後端決定

回傳的資料直接帶顯示名稱，不帶使用者 id：

- 主要頻道和擲骰：玩家用角色名稱，沒有角色時用顯示名稱；GM 用顯示名稱。
- NPC 發言：用訊息當下存的 `speakerName`，劇本之後改名也不影響。
- 場外和私訊：用顯示名稱。
- 帳號已刪除：顯示「已刪除的使用者」，和房間大廳一樣。

### 角色數值標明是匯出時的數值

成員列表附上角色名稱、職業、HP、SAN，這些是房間成員本來就互相看得到的資料。其他能力值不放，因為玩家看不到別人的。房間結束後角色可以帶去別的房間或再修改，所以標題寫「匯出時的數值」，不寫「結束時的數值」。

### 依時間混排

訊息和擲骰合併後依 `createdAt` 由舊到新排，時間相同再比 `id`。一律用 Prisma 讀取時間，不用原始 SQL，避免資料庫時區設定造成時間不一致。時間在 HTML 裡用匯出者瀏覽器的時區顯示，換日時加上日期標題。

### HTML 檔可以獨立開啟，而且不能執行程式

- 只有一個檔案，樣式寫在 `<style>` 裡，不載入外部的圖片、字型或程式。
- 所有來自使用者的文字（訊息、名稱、劇本名稱、備忘錄）都先跳脫 `&`、`<`、`>`、`"`、`'` 才放進 HTML，換行用 CSS `white-space: pre-wrap` 保留。訊息裡的網址當成一般文字，不做成連結。
- 另外加上 CSP `default-src 'none'; style-src 'unsafe-inline'`，就算跳脫有遺漏，瀏覽器也不會執行程式。
- 顏色用 CSS 系統顏色（`Canvas`、`CanvasText`、`GrayText`）加 `color-scheme: light dark`，和列印版角色卡的做法一致，不寫死色碼。
- 檔名是 `團錄_<劇本名稱>_<YYYY-MM-DD>.html`，把檔名不能用的字元換成 `_`；讀不到劇本名稱時用房號。

### 兩個入口共用一個匯出視窗

1. 遊戲房右欄，備忘錄下方的「匯出團錄」按鈕。不放在頂部列，因為 `RoomTopNav` 是共用元件。
2. 遊玩結束頁 `/game-end` 的「匯出團錄」按鈕。

從遊戲房跳到結束頁時，用路由的 `state` 帶房號和是否為 GM，重新整理後仍在；直接輸入 `/game-end` 時沒有房號，只顯示「返回首頁」。離開結束頁之後，只能用原本的遊戲房網址回來，這是第一版的限制。

## Implementation Contract

- **行為**：成員按「匯出團錄」，選好要加入的內容，按「下載」後得到一個 HTML 檔。跑團中和結束後都可以匯出；匯出不會改變房間的任何資料。
- **API**：`GET /api/v1/rooms/:roomCode/session-log?include=ooc,whisper,note`，需要是房間成員。`include` 可省略，值只能是這三種，用逗號分開。回傳：

  ```ts
  interface SessionLog {
    roomCode: string;
    scriptTitle: string | null; // 劇本已刪除時是 null
    ruleSystem: string;
    exportedAt: string;
    members: {
      role: 'gm' | 'pl';
      displayName: string;
      characterName: string | null;
      occupation: string | null;
      hp: { current: number; max: number } | null;
      san: { current: number; max: number } | null;
    }[];
    entries: SessionLogEntry[]; // 由舊到新
    note: string | null; // 沒有勾選備忘錄時是 null
  }

  type SessionLogEntry =
    | {
        kind: 'message';
        channel: 'main' | 'clue' | 'ooc' | 'whisper';
        speakerName: string;
        isNpc: boolean;
        recipientName: string | null; // 只有私訊才有
        body: string;
        hasImage: boolean;
        isEdited: boolean;
        createdAt: string;
      }
    | {
        kind: 'roll';
        rollerName: string;
        isHidden: boolean;
        result: SessionLogRollResult | null; // 看不到的暗骰是 null
        createdAt: string;
      };

  interface SessionLogRollResult {
    expression: string;
    diceValues: number[];
    total: number;
    skillName: string | null;
    target: number | null;
    difficulty: 'normal' | 'hard' | 'extreme' | null;
    bonusDice: number;
    resultLabel: string | null;
  }
  ```

- **失敗模式**：未登入回 401；不是成員回 403；房間不存在回 404；`include` 有不認得的值回 400。前端讀取失敗時視窗不關閉，顯示「匯出失敗，請再試一次。」，不下載不完整的檔案。
- **驗收**：
  - 後端自動化測試涵蓋「權限沿用現有規則」表格的每一格、已刪除的訊息，以及房間結束後仍可匯出。
  - HTML 產生函式是純函式，用含有 `<script>` 和引號的訊息、名稱、劇本名稱、備忘錄測試。
  - Chrome 手動走過兩個入口；Safari 待驗證。

## Open Questions

- 會改到遊戲互動組的後端和 `shared/`，動工前要先在 DC 問過負責的人。
- 負責人和預計完成日。
- 房間結束後資料保留多久，全組還沒定；目前都是軟刪除，所以團錄一直可以匯出。
