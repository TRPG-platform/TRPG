import type { Character } from '@takoyaki/shared';

// 匯出角色卡（character-sheet「Export a character」，#108）。格式見 character-card design.md「匯出檔格式」。
// 在瀏覽器組好 JSON 直接下載，不經過伺服器。

export const CHARACTER_EXPORT_FORMAT = 'takoyaki-character';
export const CHARACTER_EXPORT_VERSION = 1;

export interface CharacterExportFile {
  format: typeof CHARACTER_EXPORT_FORMAT;
  version: typeof CHARACTER_EXPORT_VERSION;
  exportedAt: string;
  character: {
    name: string;
    occupation: string;
    ruleSystem: string;
    tags: string[];
    ruleData: Record<string, unknown>;
    /** 肖像嵌成 data URL；沒有肖像或讀不到時是 null。 */
    portrait: string | null;
  };
}

/**
 * 組出匯出檔內容。不放 id、ownerId、updatedAt：匯入時會建立新角色，屬於匯入的人。
 * `portrait` 由呼叫端先轉好（見 readPortraitAsDataUrl）。
 */
export function buildCharacterExport(
  character: Character,
  portrait: string | null,
  now = new Date(),
): CharacterExportFile {
  return {
    format: CHARACTER_EXPORT_FORMAT,
    version: CHARACTER_EXPORT_VERSION,
    exportedAt: now.toISOString(),
    character: {
      name: character.name,
      occupation: character.occupation,
      ruleSystem: character.ruleSystem,
      tags: [...character.tags],
      ruleData: structuredClone(character.ruleData),
      portrait,
    },
  };
}

/** 檔名用角色名稱：Windows 不允許的字元換成底線，沒有名稱時用「未命名調查員」。 */
export function exportFileName(name: string): string {
  const safe = name
    .trim()
    // eslint-disable-next-line no-control-regex -- 控制字元也不能出現在檔名裡
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/, '');
  return `${safe || '未命名調查員'}.json`;
}

/**
 * 肖像轉成 data URL 才能嵌進檔案：本來就是 data URL 直接用（編輯器上傳的都是），
 * 其他網址（之後改存伺服器時）下載下來轉換；讀不到就回傳 null，匯出照常進行。
 */
export async function readPortraitAsDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** 讓瀏覽器下載這個 JSON 檔。 */
export function downloadJson(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // 等瀏覽器開始下載再釋放
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 匯出一張已存檔的角色卡；角色有肖像但讀不到時 isPortraitMissing 為 true。 */
export async function exportCharacter(
  character: Character,
): Promise<{ isPortraitMissing: boolean }> {
  const portrait = await readPortraitAsDataUrl(character.portraitUrl);
  downloadJson(exportFileName(character.name), buildCharacterExport(character, portrait));
  return { isPortraitMissing: character.portraitUrl !== null && portrait === null };
}
