// 頭像的存檔與刪檔：放在 server/uploads/avatars/（不進 git）。
// 後端共用規格「上傳圖片各組自己做」；之後改成雲端儲存時，只要換掉這個檔案。
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { UPLOADS_DIR, UPLOADS_URL } from '../uploads.js';
import type { AvatarExtension } from './rules.js';

const AVATAR_DIR = path.join(UPLOADS_DIR, 'avatars');
const AVATAR_URL_PREFIX = `${UPLOADS_URL}/avatars/`;
const AVATAR_FILE_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/** 用隨機檔名存檔，回傳要存進資料庫的網址。 */
export async function saveAvatar(data: Buffer, extension: AvatarExtension): Promise<string> {
  await mkdir(AVATAR_DIR, { recursive: true });
  const fileName = `${randomUUID()}.${extension}`;
  await writeFile(path.join(AVATAR_DIR, fileName), data, { flag: 'wx' });
  return AVATAR_URL_PREFIX + fileName;
}

/**
 * 刪掉網址對應的頭像檔。只刪 saveAvatar 產生的檔名，其他網址不動（避免被拿來刪別的檔）。
 * 刪不掉時只記錄錯誤，不讓整個請求失敗（資料庫已經改好了）。
 */
export async function deleteAvatar(url: string | null): Promise<void> {
  if (!url?.startsWith(AVATAR_URL_PREFIX)) return;
  const fileName = url.slice(AVATAR_URL_PREFIX.length);
  if (!AVATAR_FILE_NAME.test(fileName)) return;
  try {
    await unlink(path.join(AVATAR_DIR, fileName));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('刪除頭像檔失敗：', fileName, error);
    }
  }
}
