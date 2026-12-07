import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { UPLOADS_DIR, UPLOADS_URL } from '../uploads.js';

// 角色肖像的存檔與刪檔（character-card design「肖像存在伺服器本機」）。
// 之後改成雲端儲存時，只要換掉這個檔案的 savePortrait／deletePortrait。

/** 肖像大小上限：2 MB。 */
export const MAX_PORTRAIT_BYTES = 2 * 1024 * 1024;

export type PortraitExtension = 'jpg' | 'png' | 'webp';

const PORTRAIT_DIR = path.join(UPLOADS_DIR, 'portraits');
const PORTRAIT_URL_PREFIX = `${UPLOADS_URL}/portraits/`;
const PORTRAIT_FILE_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * 看檔案開頭的位元組判斷格式，不相信檔名或瀏覽器送來的類型。
 * 不是 JPEG、PNG、WebP 時回 null。
 */
export function detectPortraitType(data: Buffer): PortraitExtension | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.length >= 8 && data.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (
    data.length >= 12 &&
    data.toString('latin1', 0, 4) === 'RIFF' &&
    data.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/** 用隨機檔名存檔，回傳要存進資料庫的網址。 */
export async function savePortrait(data: Buffer, extension: PortraitExtension): Promise<string> {
  await mkdir(PORTRAIT_DIR, { recursive: true });
  const fileName = `${randomUUID()}.${extension}`;
  await writeFile(path.join(PORTRAIT_DIR, fileName), data, { flag: 'wx' });
  return PORTRAIT_URL_PREFIX + fileName;
}

/**
 * 刪掉網址對應的肖像檔。只刪 savePortrait 產生的檔名，其他網址不動。
 * 刪不掉時只記錄錯誤，不讓整個請求失敗（資料庫已經改好了）。
 */
export async function deletePortrait(url: string | null): Promise<void> {
  if (!url?.startsWith(PORTRAIT_URL_PREFIX)) return;
  const fileName = url.slice(PORTRAIT_URL_PREFIX.length);
  if (!PORTRAIT_FILE_NAME.test(fileName)) return;
  try {
    await unlink(path.join(PORTRAIT_DIR, fileName));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('刪除肖像檔失敗：', fileName, error);
    }
  }
}
