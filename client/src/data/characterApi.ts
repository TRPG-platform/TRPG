import type { Character, CharacterInUse } from '@takoyaki/shared';

// 角色卡 API 的請求（正式資料）。和 characters.ts 分開，是因為那邊會讀 Vite 的環境變數，Node 測試載不進來。

/** 讀出後端共用錯誤格式 { error: { code, message, fields? } } 的訊息；讀不到就用 fallback。 */
export async function errorMessage(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  return body?.error?.message ?? fallback;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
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

/** 我的角色：角色卡＋使用中的房號（character-sheet「Character in use」）。 */
export type MyCharacter = Character & CharacterInUse;

export type CharacterChanges = Pick<
  Character,
  'name' | 'occupation' | 'portraitUrl' | 'tags' | 'ruleData' | 'updatedAt'
>;

/** 角色欄位已經存好，但肖像沒上傳成功。saved 是存好的角色，再存一次要用它的 updatedAt。 */
export class PortraitUploadError extends Error {
  readonly saved: MyCharacter;

  constructor(saved: MyCharacter, reason: string) {
    super(`角色已儲存，但肖像上傳失敗：${reason}`);
    this.saved = saved;
  }
}

/** 上傳肖像（multipart，欄位名 portrait），回傳含新肖像網址的完整角色卡。 */
async function uploadPortrait(id: string, dataUrl: string): Promise<MyCharacter> {
  const form = new FormData();
  form.append('portrait', await (await fetch(dataUrl)).blob(), 'portrait');
  // 不能用 request()：multipart 的 Content-Type 要由瀏覽器自己帶 boundary
  const response = await fetch(`/api/v1/characters/${encodeURIComponent(id)}/portrait`, {
    method: 'PUT',
    body: form,
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, `HTTP ${response.status}`));
  }
  return (await response.json()) as MyCharacter;
}

/** 選了新肖像（portraitUrl 是 data URL）時，欄位存好後接著上傳；沒選就直接回傳 saved。 */
async function withNewPortrait(
  saved: MyCharacter,
  portraitUrl: string | null,
): Promise<MyCharacter> {
  if (!portraitUrl?.startsWith('data:')) return saved;
  try {
    return await uploadPortrait(saved.id, portraitUrl);
  } catch (error) {
    throw new PortraitUploadError(saved, error instanceof Error ? error.message : '請再試一次');
  }
}

/**
 * 用填好的內容新增角色（按「確定新增」時才呼叫），一次就存好整張卡。
 * 內容被拒時不會建立角色；肖像上傳失敗時角色已經建立，錯誤會附上建立好的角色。
 */
export async function createCharacterInApi(changes: CharacterChanges): Promise<MyCharacter> {
  const { name, occupation, tags, ruleData, portraitUrl } = changes;
  const created = await request<MyCharacter>('/api/v1/characters', {
    method: 'POST',
    body: JSON.stringify({ name, occupation, tags, ruleData }),
  });
  return withNewPortrait(created, portraitUrl);
}

/**
 * 存檔。選了新肖像（portraitUrl 是 data URL）時，先存欄位再上傳肖像：
 * 版本衝突會在存欄位時被擋下，不會換掉別處剛存的肖像。
 */
export async function saveCharacterToApi(
  id: string,
  changes: CharacterChanges,
): Promise<MyCharacter> {
  const { portraitUrl } = changes;
  const isNewPortrait = portraitUrl?.startsWith('data:') ?? false;
  const saved = await request<MyCharacter>(`/api/v1/characters/${encodeURIComponent(id)}`, {
    method: 'PUT',
    // portraitUrl 是 undefined 時不會送出，伺服器就保留原本的肖像
    body: JSON.stringify(isNewPortrait ? { ...changes, portraitUrl: undefined } : changes),
  });
  return withNewPortrait(saved, portraitUrl);
}
