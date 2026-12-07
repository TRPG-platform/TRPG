import type { Character } from '@takoyaki/shared';

// 角色列表的搜尋、排序與翻頁規則。

/** 筆記本單頁（左頁或右頁）的拍立得格數：3 欄 × 2 列。 */
export const SLOTS_PER_PAGE = 6;

/** 一次翻開的左右兩頁共幾格；「新增」也佔一格，排在第一格。 */
export const SLOTS_PER_SPREAD = SLOTS_PER_PAGE * 2;

/** 名字、職業或標籤包含關鍵字（不分大小寫）。 */
export function matchesSearch(character: Character, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [character.name, character.occupation, ...character.tags].some((text) =>
    text.toLowerCase().includes(q),
  );
}

/** 列表排序（character-sheet「Sort my characters」）：依最後編輯時間。 */
export type RosterSort = 'recent' | 'oldest';

/** 排序按鈕上的字（顯示目前的排序，按一下切換）。 */
export const ROSTER_SORT_LABELS: Record<RosterSort, string> = {
  recent: '最新',
  oldest: '最早',
};

/** 依最後編輯時間排序，回傳新的陣列。 */
export function sortCharacters<T extends Pick<Character, 'updatedAt'>>(
  characters: T[],
  sort: RosterSort,
): T[] {
  const direction = sort === 'recent' ? -1 : 1;
  return [...characters].sort((a, b) => direction * a.updatedAt.localeCompare(b.updatedAt));
}

// 選過的排序記在瀏覽器，下次打開沿用
const SORT_STORAGE_KEY = 'takoyaki.characterSort';

export function readRosterSort(): RosterSort {
  try {
    return localStorage.getItem(SORT_STORAGE_KEY) === 'oldest' ? 'oldest' : 'recent';
  } catch {
    return 'recent';
  }
}

export function saveRosterSort(sort: RosterSort): void {
  try {
    localStorage.setItem(SORT_STORAGE_KEY, sort);
  } catch {
    // localStorage 不能用時只在這次生效
  }
}

/** 總頁數（以左右兩頁為一頁計算，新增格也佔一格）。 */
export function pageCount(characterCount: number): number {
  return Math.max(1, Math.ceil((characterCount + 1) / SLOTS_PER_SPREAD));
}
