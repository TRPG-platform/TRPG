import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { UPLOADS_DIR } from '../uploads.js';
import { versionedImageUrl } from '../scripts/script-image-url.js';

// 房間的封面＝劇本封面。劇本圖片按擁有者分資料夾，/api/v1/scripts/images 只讀得到自己的，
// 所以給其他人看的封面改走 GET /api/v1/rooms/:roomCode/cover（近期開團卡片、房間大廳）。

const UPLOADED_COVER = /^\/api\/v1\/scripts\/images\/([0-9a-f-]{36}\.(?:png|jpg|webp))$/;

/** 上傳到本站的劇本封面檔名；外部網址或沒有封面時是 null。 */
function uploadedCoverFilename(coverUrl: string | null): string | null {
  if (!coverUrl) return null;
  return UPLOADED_COVER.exec(versionedImageUrl(coverUrl))?.[1] ?? null;
}

/**
 * 給房間成員或近期開團用的封面網址：
 * - 上傳的圖片 → /api/v1/rooms/<房號>/cover?v=<檔名>（換封面時網址跟著變，瀏覽器不會拿到舊圖）
 * - 外部 http(s) 網址 → 原樣
 * - 沒有封面 → null
 */
export function roomCoverUrl(roomCode: string, coverUrl: string | null): string | null {
  if (!coverUrl) return null;
  const filename = uploadedCoverFilename(coverUrl);
  if (filename) return `/api/v1/rooms/${roomCode}/cover?v=${encodeURIComponent(filename)}`;
  return /^https?:\/\//i.test(coverUrl) ? coverUrl : null;
}

/** 劇本封面在硬碟上的位置（跟 script-image-api 存檔的規則一樣）；不是上傳的圖片時是 null。 */
export function coverFile(ownerId: string, coverUrl: string | null): { path: string; filename: string } | null {
  const filename = uploadedCoverFilename(coverUrl);
  if (!filename) return null;
  const directory = createHash('sha256').update(ownerId).digest('hex');
  return { path: join(UPLOADS_DIR, 'script-images', directory, filename), filename };
}
