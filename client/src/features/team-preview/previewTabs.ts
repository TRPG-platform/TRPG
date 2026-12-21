import { PREVIEW_LOBBY_CODE, PREVIEW_ROOM_CODE } from './previewMode';

// 測試網站底部預覽頁籤的內容（只在測試網站分支）。

interface PreviewTab {
  label: string;
  /** 只有一個視角的頁面 */
  path?: string;
  /** 房間大廳、遊戲房：GM 和 PL 兩種視角 */
  views?: { gm: string; pl: string };
}

/** 假遊戲房的兩種視角 */
export const PREVIEW_GAME_PATHS = {
  gm: `/rooms/${PREVIEW_ROOM_CODE}/game`,
  pl: `/rooms/${PREVIEW_ROOM_CODE}/game?view=pl`,
};

export const PREVIEW_TABS: PreviewTab[] = [
  { label: '首頁', path: '/' },
  { label: '帳號設定', path: '/account' },
  { label: '劇本庫', path: '/scripts' },
  { label: '角色卡', path: '/characters' },
  { label: '房間大廳', views: { gm: `/rooms/${PREVIEW_LOBBY_CODE}`, pl: `/rooms/${PREVIEW_LOBBY_CODE}?view=pl` } },
  { label: '遊戲房', views: PREVIEW_GAME_PATHS },
];

/** 目前網址對應哪個頁籤（預覽模式才會標出來）。 */
export function activePreviewPath(pathname: string, search: string): string | null {
  const view = new URLSearchParams(search).get('view') === 'pl' ? '?view=pl' : '';
  const current = pathname + view;
  for (const tab of PREVIEW_TABS) {
    if (tab.path === pathname) return tab.path;
    if (tab.views && (tab.views.gm === current || tab.views.pl === current)) return current;
  }
  return null;
}
