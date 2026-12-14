import {
  createBlankRuleData,
  type Character,
  type CharacterInUse,
  type CharacterListItem,
} from '@takoyaki/shared';
import { dataSource } from './index';
import { sampleCharacter } from './mock';
import { mockCharacters } from './mockCharacters';

// 角色卡的資料存取（character-card）。API 路徑依 character-card design.md。
// mock 模式下資料存在記憶體，重新整理頁面就會回到初始假資料。

/** 我的角色：角色卡＋使用中的房號（character-sheet「Character in use」）。 */
export type MyCharacter = Character & CharacterInUse;

/** mock 模式：斯卓貝瑞被選在房間 A7F3K9（等待中），用來看使用中角色的唯讀畫面。 */
const MOCK_IN_USE: Record<string, string> = { [sampleCharacter.id]: 'A7F3K9' };

let mockStore: MyCharacter[] = mockCharacters.map((character) => ({
  ...structuredClone(character),
  inUseRoomCode: MOCK_IN_USE[character.id] ?? null,
}));

const now = () => new Date().toISOString();

/** 讀出後端共用錯誤格式 { error: { code, message, fields? } } 的訊息；讀不到就用 fallback。 */
async function errorMessage(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  return body?.error?.message ?? fallback;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  if (!response.ok) {
    const fallback = `${init.method ?? 'GET'} ${path} 失敗（HTTP ${response.status}）。`;
    throw new Error(await errorMessage(response, fallback));
  }
  return (await response.json()) as T;
}

/** 目前使用者的角色，最後編輯的排在前面。 */
export async function listMyCharacters(signal?: AbortSignal): Promise<MyCharacter[]> {
  if (dataSource === 'mock') {
    return structuredClone(mockStore).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  const items = await request<CharacterListItem[]>('/api/v1/characters', { signal });
  return Promise.all(
    items.map((item) =>
      request<MyCharacter>(`/api/v1/characters/${encodeURIComponent(item.id)}`, { signal }),
    ),
  );
}

/** 建立名為「未命名調查員」的新角色。 */
export async function createCharacter(): Promise<MyCharacter> {
  if (dataSource === 'mock') {
    const created: MyCharacter = {
      id: `char-${crypto.randomUUID()}`,
      ownerId: mockStore[0]?.ownerId ?? 'sample-player',
      name: '未命名調查員',
      occupation: '',
      portraitUrl: null,
      ruleSystem: 'CoC 7e',
      ruleData: createBlankRuleData() as unknown as Record<string, unknown>,
      tags: [],
      updatedAt: now(),
      inUseRoomCode: null,
    };
    mockStore = [...mockStore, created];
    return structuredClone(created);
  }
  return request('/api/v1/characters', {
    method: 'POST',
    body: JSON.stringify({ name: '未命名調查員' }),
  });
}

export type CharacterChanges = Pick<
  Character,
  'name' | 'occupation' | 'portraitUrl' | 'tags' | 'ruleData' | 'updatedAt'
>;

/** 存檔。正式版只送原始輸入，伺服器回傳含衍生數值的完整角色卡。 */
export async function saveCharacter(id: string, changes: CharacterChanges): Promise<MyCharacter> {
  if (dataSource === 'mock') {
    const current = mockStore.find((item) => item.id === id);
    if (!current) throw new Error('找不到這個角色。');
    // 和伺服器一樣：使用中的角色不能從角色卡頁存檔（409 character-in-use）
    if (current.inUseRoomCode) {
      throw new Error(`這個角色正在房間中使用，無法編輯（房號 ${current.inUseRoomCode}）`);
    }
    const saved: MyCharacter = { ...current, ...structuredClone(changes), updatedAt: now() };
    mockStore = mockStore.map((item) => (item.id === id ? saved : item));
    return structuredClone(saved);
  }
  return request(`/api/v1/characters/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(changes),
  });
}

export async function deleteCharacter(id: string): Promise<void> {
  if (dataSource === 'mock') {
    const current = mockStore.find((item) => item.id === id);
    if (current?.inUseRoomCode) {
      throw new Error(`這個角色正在房間中使用，無法刪除（房號 ${current.inUseRoomCode}）`);
    }
    mockStore = mockStore.filter((item) => item.id !== id);
    return;
  }
  const response = await fetch(`/api/v1/characters/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    // 409 character-in-use：角色正在房間中使用
    const fallback =
      response.status === 409
        ? '這個角色正在房間中使用，無法刪除'
        : `刪除失敗（HTTP ${response.status}）。`;
    throw new Error(await errorMessage(response, fallback));
  }
}
