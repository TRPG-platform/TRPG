import {
  createBlankRuleData,
  deriveSheet,
  normalizeRuleData,
  type Character,
  type CharacterApiError,
  type CharacterDetail,
  type CharacterListItem,
} from '@takoyaki/shared';
import { dataSource } from './index';
import { mockCharacters } from './mockCharacters';

// 角色卡的資料存取（character-card）。API 路徑依 character-card design.md「角色卡 API」。
// mock 模式下資料存在記憶體，重新整理頁面就會回到初始假資料。
//
// 檔案分兩段：
// - 上半段（listCharacterSummaries 到 uploadCharacterPortrait）：2026-12-05 決定的新 API，角色卡頁使用。
// - 下半段（listMyCharacters、createCharacter、saveCharacter）：舊介面，房間大廳的建立新角色、
//   查看角色卡還在用。TODO(room-lobby)：和 Trista 討論後改用上半段的函式，再刪掉舊介面。
// 兩段共用同一份 mock 資料，所以在大廳建立的假角色，角色卡頁也看得到。

let mockStore: Character[] = structuredClone(mockCharacters);

const now = () => new Date().toISOString();

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  if (!response.ok)
    throw new Error(`${init.method ?? 'GET'} ${path} 失敗（HTTP ${response.status}）。`);
  return (await response.json()) as T;
}

// ---- 新 API（角色卡頁） ----

/** 存檔被拒：400 輸入不合規則、409 在別處被改過（latest 是最新的整張卡）、413 肖像太大。 */
export class CharacterSaveError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field?: string,
    readonly latest?: CharacterDetail,
  ) {
    super(message);
  }
}

/** 送出請求並讀回 JSON；失敗時丟 CharacterSaveError，訊息用伺服器回的。 */
async function send<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, init);
  if (response.ok) return (await response.json()) as T;
  let body: Partial<CharacterApiError> = {};
  try {
    body = (await response.json()) as CharacterApiError;
  } catch {
    // 不是 JSON（例如 500 的 HTML 錯誤頁），用預設訊息
  }
  throw new CharacterSaveError(
    response.status,
    body.message ?? `${init.method ?? 'GET'} ${path} 失敗（HTTP ${response.status}）`,
    body.field,
    body.character,
  );
}

const sendJson = <T>(path: string, method: string, body: unknown) =>
  send<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const characterPath = (id: string) => `/api/characters/${encodeURIComponent(id)}`;

/** 存檔時送出的整張卡（只有原始輸入）。 */
export interface CharacterInput {
  name: string;
  occupation: string;
  tags: string[];
  ruleData: Record<string, unknown>;
  /** 只有要移除肖像時送 null；不送代表不變（換新肖像用 uploadCharacterPortrait）。 */
  portraitUrl?: null;
}

function mockDetail(character: Character): CharacterDetail {
  const data = normalizeRuleData(character.ruleData);
  return { ...structuredClone(character), derived: deriveSheet(data, character.occupation) };
}

function mockFind(id: string): Character {
  const found = mockStore.find((item) => item.id === id);
  if (!found) throw new CharacterSaveError(404, '找不到這個角色');
  return found;
}

/** 列表用的摘要，最後編輯的在前面。分頁與搜尋在前端做。 */
export async function listCharacterSummaries(signal?: AbortSignal): Promise<CharacterListItem[]> {
  if (dataSource === 'mock') {
    return mockStore
      .map(({ id, name, occupation, portraitUrl, tags, updatedAt }) => ({
        id,
        name,
        occupation,
        portraitUrl,
        tags: [...tags],
        updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  return send('/api/characters', { signal });
}

/** 整張卡，含伺服器算好的衍生數值。 */
export async function getCharacter(id: string, signal?: AbortSignal): Promise<CharacterDetail> {
  if (dataSource === 'mock') return mockDetail(mockFind(id));
  return send(characterPath(id), { signal });
}

/** 按「確定新增」時建立角色。 */
export async function createCharacterCard(input: CharacterInput): Promise<CharacterDetail> {
  if (dataSource === 'mock') {
    const created: Character = {
      id: `char-${crypto.randomUUID()}`,
      ownerId: mockStore[0]?.ownerId ?? 'sample-player',
      name: input.name,
      occupation: input.occupation,
      portraitUrl: null,
      ruleSystem: 'CoC 7e',
      ruleData: structuredClone(input.ruleData),
      tags: [...input.tags],
      updatedAt: now(),
    };
    mockStore = [...mockStore, created];
    return mockDetail(created);
  }
  return sendJson(`/api/characters`, 'POST', input);
}

/**
 * 按「確定修改」時存整張卡。updatedAt 是打開時讀到的；
 * 在別處被改過時丟 status 409 的 CharacterSaveError，latest 是最新的整張卡。
 */
export async function updateCharacterCard(
  id: string,
  input: CharacterInput,
  updatedAt: string,
): Promise<CharacterDetail> {
  if (dataSource === 'mock') {
    const current = mockFind(id);
    if (current.updatedAt !== updatedAt) {
      throw new CharacterSaveError(409, '角色卡已在別處更新', undefined, mockDetail(current));
    }
    const saved: Character = {
      ...current,
      name: input.name,
      occupation: input.occupation,
      tags: [...input.tags],
      ruleData: structuredClone(input.ruleData),
      portraitUrl: input.portraitUrl === null ? null : current.portraitUrl,
      updatedAt: now(),
    };
    mockStore = mockStore.map((item) => (item.id === id ? saved : item));
    return mockDetail(saved);
  }
  return sendJson(characterPath(id), 'PUT', { ...input, updatedAt });
}

/** 上傳肖像，回傳整張卡（updatedAt 會變新，之後存檔要用這個）。 */
export async function uploadCharacterPortrait(id: string, image: Blob): Promise<CharacterDetail> {
  if (dataSource === 'mock') {
    const saved: Character = {
      ...mockFind(id),
      portraitUrl: URL.createObjectURL(image),
      updatedAt: now(),
    };
    mockStore = mockStore.map((item) => (item.id === id ? saved : item));
    return mockDetail(saved);
  }
  const body = new FormData();
  body.append('portrait', image, 'portrait.jpg');
  return send(`${characterPath(id)}/portrait`, { method: 'PUT', body });
}

// ---- 舊介面（房間大廳還在用，見檔案開頭說明） ----

/** 目前使用者的角色，最後編輯的排在前面。 */
export async function listMyCharacters(signal?: AbortSignal): Promise<Character[]> {
  if (dataSource === 'mock') {
    return structuredClone(mockStore).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  return request('/api/characters', { signal });
}

/** 建立名為「未命名調查員」的新角色。 */
export async function createCharacter(): Promise<Character> {
  if (dataSource === 'mock') {
    const created: Character = {
      id: `char-${crypto.randomUUID()}`,
      ownerId: mockStore[0]?.ownerId ?? 'sample-player',
      name: '未命名調查員',
      occupation: '',
      portraitUrl: null,
      ruleSystem: 'CoC 7e',
      ruleData: createBlankRuleData() as unknown as Record<string, unknown>,
      tags: [],
      updatedAt: now(),
    };
    mockStore = [...mockStore, created];
    return structuredClone(created);
  }
  return request('/api/characters', {
    method: 'POST',
    body: JSON.stringify({ name: '未命名調查員' }),
  });
}

export type CharacterChanges = Pick<
  Character,
  'name' | 'occupation' | 'portraitUrl' | 'tags' | 'ruleData'
>;

/** 存檔。正式版只送原始輸入，伺服器回傳含衍生數值的完整角色卡。 */
export async function saveCharacter(id: string, changes: CharacterChanges): Promise<Character> {
  if (dataSource === 'mock') {
    const current = mockStore.find((item) => item.id === id);
    if (!current) throw new Error('找不到這個角色。');
    const saved: Character = { ...current, ...structuredClone(changes), updatedAt: now() };
    mockStore = mockStore.map((item) => (item.id === id ? saved : item));
    return structuredClone(saved);
  }
  return request(`/api/characters/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
}

export async function deleteCharacter(id: string): Promise<void> {
  if (dataSource === 'mock') {
    mockStore = mockStore.filter((item) => item.id !== id);
    return;
  }
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (response.status === 409) throw new Error('這個角色正在房間中使用，無法刪除');
  if (!response.ok) throw new Error(`刪除失敗（HTTP ${response.status}）。`);
}
