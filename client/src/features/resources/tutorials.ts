import charactersIdentity from './images/characters-identity.jpg';
import charactersNewStats from './images/characters-new-stats.jpg';
import charactersRoster from './images/characters-roster.jpg';
import donate from './images/donate.jpg';
import donateResult from './images/donate-result.jpg';
import gameRoomDice from './images/game-room-dice.jpg';
import gameRoomGm from './images/game-room-gm.jpg';
import gmLobbyPickScript from './images/gm-lobby-pick-script.jpg';
import gmLobby from './images/gm-lobby.jpg';
import homeCreateRoom from './images/home-create-room.jpg';
import joinRoom from './images/join-room.jpg';
import plLobby from './images/pl-lobby.jpg';
import scriptsEditor from './images/scripts-editor.jpg';
import scriptsLibrary from './images/scripts-library.jpg';

// 教學與資源頁的功能教學內容。
// 截圖是 mock 模式（VITE_DATA_SOURCE=mock）、視窗 1280×800 的實際畫面；畫面改版後要重新截圖。

/**
 * 截圖上要框起來的按鈕或區塊。座標是截圖原尺寸（1280×800）的像素，
 * 從瀏覽器量 getBoundingClientRect 得到；重新截圖時要一起重量。
 */
export interface TutorialHighlight {
  /** 框旁顯示的名稱，和說明文字裡的按鈕名稱一致。 */
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 名稱放在框的哪一側；不填時放上方（框太靠近上緣時放下方）。名稱會互相重疊時才指定。 */
  labelSide?: 'top' | 'bottom' | 'left' | 'right';
}

export interface TutorialStep {
  title: string;
  /** 說明文字，一個字串一段。 */
  body: string[];
  /** 補充提醒，顯示成列點。 */
  tips?: string[];
  image: string;
  /** 圖片替代文字：描述截圖裡看得到的重點。 */
  imageAlt: string;
  /**
   * 截圖上框起來標示的按鈕：只標看外觀看不出用途的（圖示按鈕、文字沒寫出用途的按鈕），
   * 寫著「建立房間」「確定新增」這類一看就懂的按鈕不標。
   */
  highlights?: TutorialHighlight[];
}

export interface TutorialSection {
  /** 網頁錨點，例如 /resources#rooms。 */
  id: string;
  title: string;
  summary: string;
  /** 「前往」按鈕的連結；沒有對應頁面時不顯示。 */
  link?: { label: string; href: string };
  steps: TutorialStep[];
}

/** 截圖的原始尺寸，讓圖片載入前就先佔好位置。 */
export const SCREENSHOT_WIDTH = 1280;
export const SCREENSHOT_HEIGHT = 800;

export const TUTORIAL_SECTIONS: TutorialSection[] = [
  {
    id: 'rooms',
    title: '建立與加入房間',
    summary: 'GM 開好房間、選好劇本後，把房號給玩家；玩家用房號加入、選好角色，就能一起開團。',
    link: { label: '前往加入房間', href: '/join' },
    steps: [
      {
        title: '在首頁建立房間',
        body: [
          '在首頁按「建立房間」，會開好一個新房間並進入 GM 大廳。建立房間的人就是這個房間的 GM（主持人）。',
        ],
        image: homeCreateRoom,
        imageAlt: '首頁主視覺區，左下方有「建立房間」和「搜尋團務」兩個按鈕。',
      },
      {
        title: '選擇這次要跑的劇本',
        body: [
          'GM 大廳左側的劇本欄按「＋ 選擇劇本」，從劇本庫挑一本，再按「選擇」。選好後，玩家也能在大廳看到劇本的簡介。',
        ],
        tips: ['有玩家按下準備後，就不能再更換劇本。', '還沒選劇本時不能開始跑團。'],
        image: gmLobbyPickScript,
        imageAlt: '「選擇劇本」視窗，列出六本劇本的封面、規則、人數與場景數。',
      },
      {
        title: '調整跑團設定、邀請玩家',
        body: [
          '「跑團設定」可以選使用規則，並開關特效、密語頻道，或禁止玩家使用既有角色。右側「佈告欄」按鉛筆圖示，可以寫開團公告與團務須知給玩家看。',
          '按右上角的房號可以複製房號，旁邊的連結按鈕可以複製邀請連結，傳給玩家就能加入。',
        ],
        image: gmLobby,
        imageAlt: 'GM 大廳：左側劇本欄、中間跑團設定與玩家列表、右側佈告欄，右上角是房號 A7F3K9。',
        highlights: [
          { label: '編輯佈告欄', x: 1172, y: 210, width: 34, height: 34 },
          { label: '複製房號', x: 1057, y: 99, width: 136, height: 31, labelSide: 'left' },
          { label: '邀請連結', x: 1211, y: 99, width: 33, height: 31 },
        ],
      },
      {
        title: '玩家用房號加入',
        body: [
          '玩家在首頁按「搜尋團務」進入「加入劇本房間」頁，輸入 GM 給的 6 碼房號，再按「加入房間」。',
        ],
        tips: ['房號是 6 碼英文字母或數字，輸入時會自動轉成大寫。'],
        image: joinRoom,
        imageAlt: '「加入劇本房間」頁，房號欄填入 A7F3K9，下方是「加入房間」按鈕。',
      },
      {
        title: '選角色並按下準備',
        body: [
          '進入玩家大廳後，在「我的角色」按「開始選擇角色」挑這次要用的調查員，或按「建立新角色」當場建立。選好後按右下角的準備按鈕，等 GM 開始跑團。',
        ],
        tips: ['GM 開啟「禁止 PL 使用既有角色」時，只能用「建立新角色」新增這次的角色。'],
        image: plLobby,
        imageAlt: '玩家大廳：左側是劇本「白雪之下」，中間是玩家列表與角色選擇，右側是 GM 公告欄。',
        highlights: [{ label: '準備按鈕', x: 985, y: 707, width: 224, height: 54 }],
      },
    ],
  },
  {
    id: 'characters',
    title: '角色卡',
    summary:
      '在「我的角色」管理你的調查員。角色卡是一本檔案夾，用右側的分頁切換身分、數值、技能等內容。',
    link: { label: '前往我的角色', href: '/characters' },
    steps: [
      {
        title: '調查員檔案夾',
        body: [
          '「我的角色」會列出你所有的調查員。點一張照片打開那位調查員的角色卡；用上方的搜尋框可以依名稱、職業或標籤找角色，搜尋框左邊的排序按鈕可以切換最新或最早編輯的排在前面。',
        ],
        image: charactersRoster,
        imageAlt:
          '調查員檔案夾的總覽頁，左右兩頁排著調查員的拍立得照片，第一格是「新增」，右上方有排序按鈕、搜尋框和「新增調查員」。',
      },
      {
        title: '新增調查員、決定數值',
        body: [
          '按右上角「新增調查員」或總覽裡的「＋ 新增」格，會開一本空白的角色卡。切到「數值」分頁填入各項屬性，困難、極限值和 HP、MP、SAN 等狀態會自動算好。',
          '需要擲骰決定屬性時，點右下角的骰子開啟擲骰工具。全部填好後按「確定新增」。',
        ],
        image: charactersNewStats,
        imageAlt:
          '新角色的「數值」分頁：左頁是九項屬性，右頁是 HP、MP、SAN、LUCK 等目前狀態，右下角有骰子按鈕。',
        highlights: [{ label: '擲骰工具', x: 1158, y: 667, width: 123, height: 89 }],
      },
      {
        title: '編輯角色資料',
        body: [
          '用右側的分頁切換「身分」「數值」「技能一」「技能二」「裝備」「背景」「紀錄」。修改後按「確定修改」儲存；「匯出角色卡」可以下載 PDF 或 Excel 檔；不需要的角色可以按「刪除調查員」。',
        ],
        image: charactersIdentity,
        imageAlt:
          '沈映月的「身分」分頁：左頁是肖像與姓名卡，右頁是職業、學歷、年齡與外表特徵等基本資料。',
        highlights: [{ label: '分頁', x: 1151, y: 213, width: 49, height: 433 }],
      },
    ],
  },
  {
    id: 'scripts',
    title: '劇本與遊戲房',
    summary: 'GM 在「劇本與素材管理」準備劇本；開團後所有人進入遊戲房，用聊天和擲骰推進故事。',
    link: { label: '前往劇本與素材管理', href: '/scripts' },
    steps: [
      {
        title: '劇本庫',
        body: [
          '「劇本與素材管理」列出你所有的劇本。上方可以依狀態（進行中、草稿、已完成）、規則系統或標籤篩選，也能切換卡片／清單檢視；按星號把常用的劇本加入收藏。',
        ],
        image: scriptsLibrary,
        imageAlt:
          '劇本庫管理頁：上方是搜尋框與分類篩選，下方四張劇本卡片，右上有「建立新劇本」按鈕。',
        highlights: [
          { label: '切換檢視', x: 1142, y: 86, width: 82, height: 40 },
          { label: '收藏', x: 299, y: 468, width: 24, height: 35 },
        ],
      },
      {
        title: '撰寫劇本',
        body: [
          '按「＋ 建立新劇本」進入編輯頁。左側管理章節，中間分成「劇本文本」「場景設定」「NPC 管理」「素材管理」四個分頁，右側填寫劇本資訊、簡介和封面。',
          '寫到一半可以按「儲存草稿」，完成後按「發布劇本」；旁邊的垃圾桶圖示可以刪除這本劇本。',
        ],
        tips: ['還沒儲存就離開編輯頁時，會先跳出提醒。'],
        image: scriptsEditor,
        imageAlt:
          '劇本編輯頁：左側章節列表，中間是文字編輯區，右側是劇本資訊、簡介與封面圖片，右下角是刪除、儲存草稿與發布劇本按鈕。',
        highlights: [{ label: '刪除劇本', x: 992, y: 738, width: 42, height: 42 }],
      },
      {
        title: '遊戲房',
        body: [
          'GM 按「開始跑團」後，所有人進入遊戲房。中間是目前的場景與聊天室，可以切換「主要」「場外」「線索」分頁；GM 的左側是玩家列表與遊戲設定，可以私訊玩家、開關特效與密語頻道，右側是擲骰、素材（背景、NPC）與備忘錄。',
        ],
        image: gameRoomGm,
        imageAlt:
          'GM 的遊戲房：左側玩家列表與遊戲設定，中間是「夜晚的圖書館」場景與聊天室，右側是擲骰、背景與 NPC 素材、備忘錄。',
        highlights: [{ label: '擲骰', x: 1022, y: 108, width: 219, height: 131 }],
      },
      {
        title: '擲骰',
        body: [
          '點右上角的骰子打開擲骰工具。「圖形化擲骰」用點選的方式選擇擲骰類型和骰子面數；「指令擲骰」可以直接輸入指令，例如「CC 60 偵查」，或點常用指令。',
          '「結果可見範圍」選「公開擲骰」時所有人都看得到結果，選「暗骰」時只有自己和 GM 看得到結果，其他人只會看到有人進行了一次暗骰。擲完的結果會記在擲骰紀錄裡。',
        ],
        image: gameRoomDice,
        imageAlt:
          '擲骰工具視窗：指令欄輸入「CC 60 偵查」，下方是常用指令、結果可見範圍與「開始擲骰」按鈕。',
      },
    ],
  },
  {
    id: 'donate',
    title: '贊助章魚燒',
    summary: '玩得開心的話，歡迎請團隊吃顆章魚燒，我們會邊吃邊寫 bug（不是）。',
    link: { label: '前往贊助', href: '/donate' },
    steps: [
      {
        title: '請團隊吃章魚燒',
        body: [
          '右上角那枚金幣就是贊助按鈕，點下去會來到贊助頁。挑一個金額，或選「自訂金額」輸入 NT$ 10–999 的整數。',
          '按「前往付款」會換到綠界的付款頁，用信用卡付款。卡號只在綠界的頁面輸入，章魚燒不會經手。',
          '挑金額的時候，可以順手戳戳旁邊的玻璃小豬，餵飽牠會有驚喜。',
        ],
        image: donate,
        imageAlt:
          '贊助頁：左邊是 NT$ 100、300、500 與自訂金額、「前往付款」按鈕和「我的贊助紀錄」連結，右邊是一隻空的玻璃小豬撲滿。',
        highlights: [
          { label: '贊助', x: 1184, y: 4, width: 40, height: 40 },
          { label: '前往付款', x: 333, y: 423, width: 302, height: 40, labelSide: 'left' },
          { label: '玻璃小豬', x: 774, y: 312, width: 216, height: 196 },
        ],
      },
      {
        title: '付款結果與贊助紀錄',
        body: [
          '付完款會回到章魚燒，顯示這次贊助有沒有成功。還在處理中的話，頁面會自己更新，不用重新整理。',
          '付款失敗不會扣款，可以按「重新贊助」再試一次。',
          '贊助頁和結果頁都有「我的贊助紀錄」，裡面列出你每一筆付款成功的贊助。',
        ],
        image: donateResult,
        imageAlt: '付款結果頁：顯示「贊助成功，謝謝你！」、金額 NT$ 300 和「我的贊助紀錄」連結。',
        highlights: [
          { label: '我的贊助紀錄', x: 592, y: 382, width: 96, height: 30, labelSide: 'bottom' },
        ],
      },
    ],
  },
];
