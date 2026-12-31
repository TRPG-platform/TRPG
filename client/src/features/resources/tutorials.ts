import accountSettings from './images/account-settings.jpg';
import charactersIdentity from './images/characters-identity.jpg';
import charactersNewStats from './images/characters-new-stats.jpg';
import charactersRoster from './images/characters-roster.jpg';
import diceAttribute from './images/dice-attribute.jpg';
import diceSkill from './images/dice-skill.jpg';
import donate from './images/donate.jpg';
import donateResult from './images/donate-result.jpg';
import gameEnd from './images/game-end.jpg';
import gameRoomDice from './images/game-room-dice.jpg';
import gameRoomGm from './images/game-room-gm.jpg';
import gameRoomLeave from './images/game-room-leave.jpg';
import gameRoomPl from './images/game-room-pl.jpg';
import gameRoomScenes from './images/game-room-scenes.jpg';
import gameRoomScript from './images/game-room-script.jpg';
import gmLobbyPickScript from './images/gm-lobby-pick-script.jpg';
import gmLobby from './images/gm-lobby.jpg';
import homeCreateRoom from './images/home-create-room.jpg';
import joinRoom from './images/join-room.jpg';
import login from './images/login.jpg';
import plLobby from './images/pl-lobby.jpg';
import scriptsEditor from './images/scripts-editor.jpg';
import scriptsLibrary from './images/scripts-library.jpg';
import scriptsScenes from './images/scripts-scenes.jpg';
import scriptsShare from './images/scripts-share.jpg';

// 教學與資源頁的功能教學內容。
// 截圖都是視窗 1280×800 的實際畫面；畫面改版後要重新截圖。
// - 登入、帳號設定、贊助：mock 模式（VITE_DATA_SOURCE=mock）。
//   帳號選單拿掉只有管理員才有的「管理後台」。
// - 首頁、加入房間、劇本庫、劇本編輯：api 模式，
//   用《末班站的失物招領》開團，劇本庫另外放《白雪之下》，GM 和玩家各登入一次截圖。
// - 角色卡、大廳、遊戲房、擲骰：api 模式，角色用五張範例角色（features/characters/exampleCharacters.ts），
//   房間也用《末班站的失物招領》；封面和站務室、失物室、月台的圖取自舊的教學截圖。
// - 結束頁：api 模式，用 docs/testing/test-script-seventh-passenger.md 的測試劇本開團。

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
    id: 'account',
    title: '帳號與設定',
    summary: '用 Email，或直接用 Google、Discord 帳號登入。登入後可以在帳號設定換頭像、調整背景音樂。',
    link: { label: '前往帳號設定', href: '/account' },
    steps: [
      {
        title: '登入或註冊',
        body: [
          '輸入 Email 和密碼後按「立即登入」；還沒有帳號就按下方的「立即註冊」。也可以按「使用 Google 帳號」或「使用 Discord 帳號」直接登入或註冊，不用另外設定密碼。',
        ],
        tips: [
          '忘記密碼時按「忘記密碼？」，依照畫面指示重設。',
          '每次操作都會延長登入期限，連續 7 天沒有使用才需要重新登入。',
        ],
        image: login,
        imageAlt:
          '登入頁：右側是 Email 與密碼欄、「立即登入」按鈕，下方有 Google 和 Discord 登入按鈕與「立即註冊」連結。',
      },
      {
        title: '帳號設定',
        body: [
          '點右上角的頭像打開帳號選單，選「帳號設定」。在這裡可以更換頭像、修改顯示名稱和密碼，也能管理目前登入中的裝置。',
          '「偏好設定」可以開關背景音樂、調整音量，或開啟「減少動畫」，省略翻頁等動畫。這兩項只套用在目前這台瀏覽器。',
        ],
        tips: ['「刪除帳號」會一併刪除你的角色卡和劇本，刪除後無法復原。'],
        image: accountSettings,
        imageAlt:
          '帳號設定頁：個人資料、帳號安全、偏好設定（背景音樂、音量、減少動畫）與刪除帳號四個區塊，右上角的帳號選單已打開。',
        highlights: [{ label: '帳號選單', x: 1226, y: 4, width: 40, height: 40, labelSide: 'left' }],
      },
    ],
  },
  {
    id: 'rooms',
    title: '建立與加入房間',
    summary: 'GM 選好劇本、開好房間後，把房號給玩家；玩家用房號加入、選好角色，就能一起開團。',
    link: { label: '前往加入房間', href: '/join' },
    steps: [
      {
        title: '在首頁建立房間',
        body: [
          '在首頁按「建立房間」，會進入還沒有房號的 GM 大廳。建立房間的人就是這個房間的 GM（主持人）。',
          '下方「近期開團」列出你正在參加的房間和開團時間，點卡片就能回到房間。',
        ],
        image: homeCreateRoom,
        imageAlt:
          '登入後的首頁：主視覺左下方有「建立房間」和「搜尋團務」兩個按鈕，下方「近期開團」列出兩間房間。',
      },
      {
        title: '選擇劇本和玩家人數',
        body: [
          '按左側的「＋ 選擇劇本」，從劇本庫挑一本。下方的「玩家人數上限」會先帶入劇本的人數（不含 GM，最多 10 人），需要時可以修改。',
          '按「選擇」後才會正式建立房間，並產生房號。',
        ],
        tips: ['玩家人數上限在房間建立後就不能修改。', '有玩家按下準備後，就不能再更換劇本。'],
        image: gmLobbyPickScript,
        imageAlt:
          '「選擇劇本」視窗：兩本劇本的封面、規則、人數與場景數，已選取「末班站的失物招領」，下方玩家人數上限為 6 人。',
      },
      {
        title: '調整跑團設定、邀請玩家',
        body: [
          '「跑團設定」可以選使用規則，並開關「禁止玩家使用既有角色」「玩家畫面特效」「玩家互相私訊」。右側「佈告欄」按鉛筆圖示寫開團公告，「查看／編輯團務須知」寫給玩家的注意事項；「編輯劇本」「場景管理」可以在開團前修改這次要用的劇本。',
          '按右上角的房號可以複製房號，旁邊的連結按鈕可以複製邀請連結，傳給玩家就能加入。玩家卡片右上角的 × 可以把玩家請出房間。',
        ],
        tips: ['所有玩家都按下準備後，GM 才能按右下角的「開始跑團」。'],
        image: gmLobby,
        imageAlt:
          'GM 大廳：左側劇本欄、中間跑團設定與玩家列表、右側佈告欄與「編輯劇本」「場景管理」按鈕，右上角是房號 KR7TH6。',
        highlights: [
          { label: '編輯佈告欄', x: 1172, y: 210, width: 34, height: 34 },
          { label: '複製房號', x: 1057, y: 99, width: 136, height: 31, labelSide: 'left' },
          { label: '邀請連結', x: 1211, y: 99, width: 33, height: 31 },
          { label: '踢除玩家', x: 732, y: 315, width: 24, height: 24 },
        ],
      },
      {
        title: '玩家用房號加入',
        body: [
          '玩家在首頁按「搜尋團務」進入「加入劇本房間」頁，輸入 GM 給的 6 碼房號，再按「加入房間」。收到邀請連結的話，直接打開連結也可以。',
        ],
        tips: ['房號是 6 碼英文字母或數字，輸入時會自動轉成大寫。'],
        image: joinRoom,
        imageAlt: '「加入劇本房間」頁，房號欄填入 KR7TH6，下方是「加入房間」按鈕。',
      },
      {
        title: '選角色並按下準備',
        body: [
          '進入玩家大廳後，在「角色庫」點一位調查員，選為這次要用的角色；也可以按「建立新角色」當場建立。第一次玩可以按「使用範例角色」，挑一張填好的角色直接用。選好後按右下角的準備按鈕，等 GM 開始跑團。',
          '左上角的離開按鈕可以「暫時離開」，之後從首頁「近期開團」回來；或「退出房間」，空出自己的座位。',
        ],
        tips: [
          'GM 開啟「禁止玩家使用既有角色」時，既有角色會變暗不能選，只能用「建立新角色」或「使用範例角色」新增這次的角色。',
          '標著「使用中」的角色正在其他房間使用，不能選。',
        ],
        image: plLobby,
        imageAlt:
          '玩家大廳的「角色庫」分頁：列出溫書晴、江以恆、顧念安、石定遠等調查員，其中江以恆變暗，標著「使用中」與房號 67SZHG；清單上方有「使用範例角色」連結和「建立新角色」按鈕。',
        highlights: [
          { label: '離開房間', x: 6, y: 4, width: 40, height: 40 },
          { label: '準備按鈕', x: 985, y: 707, width: 224, height: 54 },
        ],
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
          '照片角落標著「使用中」的調查員，正在某個房間裡使用。',
        ],
        image: charactersRoster,
        imageAlt:
          '調查員檔案夾的總覽頁，左頁排著五位調查員的拍立得照片，第一格是「新增」，江以恆的照片標著「使用中」；左頁右上角有「使用範例角色」連結，畫面右上方有排序按鈕、搜尋框和「新增調查員」。',
        highlights: [{ label: '排序', x: 717, y: 60, width: 79, height: 40 }],
      },
      {
        title: '新增調查員、決定數值',
        body: [
          '按右上角「新增調查員」或總覽裡的「＋ 新增」格，會開一本空白的角色卡。切到「數值」分頁填入各項屬性，困難、極限值和 HP、MP、SAN 等狀態會自動算好。',
          '需要擲骰決定屬性時，點右下角的骰子開啟擲骰工具。全部填好後按「確定新增」，角色才會建立。',
        ],
        tips: [
          '第一次玩不知道怎麼填時，按總覽左頁右上角的「使用範例角色」，挑一張填好的角色加入角色庫，之後都可以修改。',
        ],
        image: charactersNewStats,
        imageAlt:
          '新角色的「數值」分頁：左頁是九項屬性，右頁是 HP、MP、SAN、LUCK 等目前狀態，右下角有骰子按鈕。',
        highlights: [{ label: '擲骰工具', x: 1158, y: 667, width: 123, height: 89 }],
      },
      {
        title: '編輯角色資料',
        body: [
          '用右側的分頁切換「身分」「數值」「技能一」「技能二」「裝備」「背景」「紀錄」。「身分」分頁可以上傳立繪，跑團發言時會顯示在場景上。',
          '修改後按「確定修改」儲存；「匯出角色卡」可以下載 PDF 或 Excel 檔；不需要的角色可以按「刪除調查員」。',
        ],
        tips: ['還沒儲存就重新整理或關閉分頁時，會先跳出提醒。'],
        image: charactersIdentity,
        imageAlt:
          '溫書晴的「身分」分頁：左頁是肖像與姓名卡，右頁是職業、學歷、年齡與外表特徵等基本資料。',
        highlights: [{ label: '分頁', x: 1151, y: 213, width: 49, height: 433 }],
      },
    ],
  },
  {
    id: 'scripts',
    title: '劇本與素材管理',
    summary:
      'GM 在「劇本與素材管理」準備劇本：寫好故事、設定場景圖和 NPC，開團時就會一起帶進遊戲房。',
    link: { label: '前往劇本與素材管理', href: '/scripts' },
    steps: [
      {
        title: '劇本庫',
        body: [
          '「劇本與素材管理」列出你所有的劇本。上方可以依狀態（進行中、草稿、已完成）、我的最愛、規則系統或標籤篩選，也能切換卡片／清單檢視；按星號把常用的劇本加入最愛。',
          '按「新增」開始寫一本新劇本。',
        ],
        image: scriptsLibrary,
        imageAlt:
          '劇本庫管理頁：上方是搜尋框、檢視切換與分類篩選，右側有「選取」「導入」「新增」按鈕，下方兩張劇本卡片。',
        highlights: [
          { label: '切換檢視', x: 1142, y: 86, width: 82, height: 40 },
          { label: '收藏', x: 299, y: 469, width: 24, height: 35 },
        ],
      },
      {
        title: '分享、導入與批次刪除',
        body: [
          '按「選取」後勾選劇本（可以跨頁勾選），再按「分享連結」產生一條連結傳給其他 GM，或按「刪除」一次刪掉多本。選完按「完成」離開選取模式。',
          '收到分享連結時，直接打開連結，或在劇本庫按「導入」貼上連結，劇本就會複製一份到你的劇本庫，狀態是草稿。',
        ],
        tips: [
          '每次最多分享 20 本，分享內容包含封面、場景和 NPC 圖片。',
          '等待中或跑團中的房間正在使用的劇本不能刪除。',
        ],
        image: scriptsShare,
        imageAlt:
          '劇本庫的選取模式：勾選了「末班站的失物招領」和「白雪之下」，右上方顯示「已選取 2 份」與「分享連結」「刪除」「完成」按鈕。',
      },
      {
        title: '撰寫劇本',
        body: [
          '左側管理章節，中間的「劇本文本」寫故事內容，可以加標題、粗體、清單、連結、圖片和表格；右側填劇本類型、遊玩時間、適用人數、簡介和封面。',
          '寫到一半可以按「儲存草稿」，完成後按「發布劇本」；旁邊的垃圾桶圖示可以刪除這本劇本。',
        ],
        tips: ['還沒儲存就離開編輯頁時，會先跳出提醒。'],
        image: scriptsEditor,
        imageAlt:
          '劇本「末班站的失物招領」的編輯頁：左側是章節列表，中間是第一章的劇本文本，右側是劇本資訊、簡介與封面，右下角是刪除、儲存草稿與發布劇本按鈕。',
        highlights: [{ label: '刪除劇本', x: 992, y: 738, width: 42, height: 42 }],
      },
      {
        title: '設定場景與 NPC',
        body: [
          '「場景設定」分頁可以新增場景、上傳場景圖、寫場景敘述，並在每個場景底下加入調查處（玩家可以探索的位置）。標著「開場」的場景，就是開始跑團時大家所在的地方。',
          '「NPC 管理」分頁可以建立 NPC 和他們的圖片。場景和 NPC 會出現在遊戲房 GM 的「背景」和「NPC」素材裡。',
        ],
        image: scriptsScenes,
        imageAlt:
          '「場景設定」分頁：左側場景目錄列出候車大廳（標著開場）、站務室、失物室與各自的調查處，右側是場景名稱、場景圖片與場景敘述。',
      },
    ],
  },
  {
    id: 'game-room',
    title: '遊戲房',
    summary:
      '所有玩家準備好、GM 按下「開始跑團」後，大家一起進入遊戲房，用聊天、場景和擲骰推進故事。',
    steps: [
      {
        title: 'GM 的遊戲房',
        body: [
          '中間上方是目前的場景，誰發言就會在場景上顯示他的立繪；下方的聊天室分成「主要」「場外」「線索」分頁。左側是玩家列表，每位玩家下方的色點和名稱是他目前所在的場景；點玩家可以查看並編輯他的能力值，按「私訊」可以私下傳訊息。',
          '輸入框左邊的「GM」可以切換成 NPC 的身分發言，「＋」可以傳送圖片；訊息右側的選單可以編輯或刪除訊息。在右側「NPC」分頁點一位 NPC，也能直接用他的身分發言。',
        ],
        tips: [
          '左下的「遊戲設定」可以在跑團中開關玩家畫面特效和玩家互相私訊；「禁止玩家使用既有角色」在開團後就鎖定。',
        ],
        image: gameRoomGm,
        imageAlt:
          'GM 的遊戲房：左側玩家列表與遊戲設定，中間是「候車大廳」場景，場景上有蘇晴、白星瀾、溫書晴的立繪，下方聊天室有玩家和 NPC 的對話，右側是擲骰、背景素材與「匯出團錄」按鈕。',
        highlights: [
          { label: '擲骰工具', x: 1022, y: 108, width: 220, height: 131 },
          { label: '傳送圖片', x: 314, y: 734, width: 48, height: 48, labelSide: 'left' },
          { label: '切換發言身分', x: 376, y: 741, width: 58, height: 35 },
          { label: '訊息選單', x: 934, y: 672, width: 32, height: 32 },
        ],
      },
      {
        title: '一邊看劇本一邊帶團',
        body: [
          '聊天室的「劇本」分頁只有 GM 看得到。左側目錄的「本章劇情」是劇本文本，下面是場景，展開場景可以看到它的調查處；最下面是 NPC。房間目前所在的場景會標上金色地標。',
          '打開「跟隨場景」後，房間換場景時，閱讀區會自動跳到那一段。',
        ],
        image: gameRoomScript,
        imageAlt:
          '聊天室的「劇本」分頁：左側是「跟隨場景」開關與章節目錄，右側顯示第一章「候車大廳」的場景說明，標著「目前場景」。',
      },
      {
        title: '切換場景、開放給玩家',
        body: [
          '在右側「背景」分頁點一張場景縮圖，會先在你自己的畫面切到那個場景，玩家不會跟著移動。旁邊會跳出「誰可以去」的選單，勾選玩家就會把這個場景開放給他們。',
          '玩家要自己在「場景地圖」選擇前往，所以隊伍可以分頭行動。縮圖和玩家列表上相同顏色的點，代表同一個場景。',
        ],
        image: gameRoomScenes,
        imageAlt:
          'GM 點了「站務室」縮圖：場景區換成站務室，縮圖旁跳出「誰可以去「站務室」？」選單，列出全部玩家、溫書晴、白星瀾、顧念安的勾選框。',
      },
      {
        title: '玩家的遊戲房',
        body: [
          '左側是自己的角色：HP、MP、SAN、屬性，以及「技能」「持有物」「背景」「經歷」分頁，技能可以用搜尋框找。按「編輯能力值」可以調整自己的 HP、MP、SAN 和幸運。',
          '右側「場景地圖」列出 GM 開放給你的場景，點一下並確認就能前往，新開放的場景會標上「新」。「跑團列表」可以私訊其他人；場景右上角的「特效」開關只影響自己的畫面。',
        ],
        image: gameRoomPl,
        imageAlt:
          '玩家溫書晴的遊戲房：左側是角色、屬性與技能清單，中間是場景與聊天室，右側是跑團列表、擲骰紀錄與場景地圖。',
      },
      {
        title: '離開與結束跑團',
        body: [
          '按左上角的離開按鈕，可以選「暫時離開」，房間會繼續進行，之後從首頁「近期開團」回來。',
          'GM 選「結束劇本」會關閉房間，所有人一起離開；玩家則是「退出跑團」，退出後就不能再回到這場。',
        ],
        image: gameRoomLeave,
        imageAlt: '「要離開遊戲房嗎？」視窗，有「暫時離開」「結束劇本」「取消」三個按鈕。',
        highlights: [{ label: '離開遊戲房', x: 6, y: 4, width: 40, height: 40 }],
      },
      {
        title: '匯出團錄',
        body: [
          '跑團結束後會來到結束頁，按「匯出團錄」下載一個 HTML 檔，離線也能閱讀。團錄固定包含主要頻道、線索和擲骰紀錄，也可以另外加入場外和自己的私訊。',
        ],
        tips: ['跑團中也可以隨時按遊戲房右下角的「匯出團錄」。'],
        image: gameEnd,
        imageAlt: '遊玩結束頁：吃完的章魚燒盒，寫著「大家都吃飽了。」，下方有「返回首頁」和「匯出團錄」按鈕。',
      },
    ],
  },
  {
    id: 'dice',
    title: '擲骰',
    summary: '點遊戲房右上角的骰子打開擲骰工具。擲完的結果會記在擲骰紀錄裡，跟著角色名稱一起顯示。',
    steps: [
      {
        title: '技能判定',
        body: [
          '擲骰工具一打開就是「圖形化擲骰」。「一般擲骰」選骰子面數、數量和修正值；「技能判定」選要判定的技能，成功率會從角色卡帶入，有點數的技能排在前面。',
          '再選判定難度（普通、困難、極限），需要時加上獎勵骰或懲罰骰，最後按「開始擲骰」。',
        ],
        image: diceSkill,
        imageAlt:
          '擲骰工具的「技能判定」：判定項目選了「偵察」，技能成功率 65，判定難度「普通」，指令預覽顯示「CC 65 偵察」。',
      },
      {
        title: '屬性判定與理智檢定',
        body: [
          '「屬性判定」可以用 STR、DEX 等屬性或幸運判定。判定項目選「理智（SAN）」就是理智檢定：在「調整值」填成功和失敗時要扣的 SAN，可以填數字或骰子，例如 1 和 1D6。',
        ],
        tips: ['不需要扣 SAN 時填 0。'],
        image: diceAttribute,
        imageAlt:
          '擲骰工具的「屬性判定」：判定項目選「理智（SAN）」，屬性數值 60，調整值填 1 和 1D6。',
      },
      {
        title: '指令擲骰與暗骰',
        body: [
          '「指令擲骰」可以直接輸入指令，例如「1D100」「2D6+3」，或用「CC 偵察」這樣只寫技能名稱的判定，成功率會從角色卡帶入；也可以點下方的常用指令。',
          '「結果可見範圍」選「公開擲骰」時所有人都看得到結果；選「暗骰」時只有自己和 GM 看得到結果，其他人只會看到有人進行了一次暗骰。',
        ],
        image: gameRoomDice,
        imageAlt:
          '擲骰工具的「指令擲骰」：指令欄是「CC 偵察」，下方有常用指令，結果可見範圍選「暗骰」。',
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
