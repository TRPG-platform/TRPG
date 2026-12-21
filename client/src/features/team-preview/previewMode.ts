// 測試網站的「預覽模式」（只在測試網站分支 codex/team-integration-1214，不進 dev）。
//
// 給測試者快速切換頁面、看樣式改得怎樣：
// - 開啟後整個分頁改用假資料，房間大廳、遊戲房也是假的，完全不連到真的伺服器，不會開房、不會留下紀錄
// - 開關記在 sessionStorage（只影響這個分頁），切換時整頁重新載入，重新部署後切頁面就會拿到新版
//
// 這個檔案要很小：資料存取層一載入就會讀它。假後端（fakeBackend.ts）只在預覽模式才載入。

const STORAGE_KEY = 'takoyaki.teamPreview';

/** 假遊戲房的房號；網址加 ?view=pl 是玩家視角，沒加是 GM 視角。 */
export const PREVIEW_ROOM_CODE = 'PREVW1';
/** 房間大廳沿用 mock 模式的假房間（room-lobby/routes.tsx 的 MOCK_ROOM_CODE）。 */
export const PREVIEW_LOBBY_CODE = 'A7F3K9';

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 這個分頁是不是在預覽模式（載入時決定，切換時整頁重新載入）。 */
export const isTeamPreview = readFlag();

/** 進入預覽模式並打開指定頁面（整頁重新載入，才會換成假資料、也會拿到最新版本）。 */
export function openTeamPreview(path: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // sessionStorage 不能用時沒辦法進預覽模式，照常打開頁面
  }
  window.location.assign(path);
}

/** 離開預覽模式，回到真的首頁。 */
export function leaveTeamPreview(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 本來就沒有記錄
  }
  window.location.assign('/');
}

/** 假後端安裝後提供給資料存取層用的接口；不是預覽模式時都是 undefined。 */
export interface PreviewBackendHooks {
  /** 這個 API 路徑由假後端處理（mock 模式的 readData 也要改問假後端）。 */
  handles(path: string): boolean;
  /** 圖片網址：假後端的圖片換成實際的圖片網址。 */
  imageUrl(url: string): string;
  /** 假的即時連線，取代 Socket.IO。 */
  socket(code: string): unknown;
}

export const previewBackend: { hooks?: PreviewBackendHooks } = {};

/** 圖片網址；預覽模式交給假後端換成實際的圖片。 */
export function previewImageUrl(url: string): string {
  return previewBackend.hooks?.imageUrl(url) ?? url;
}
