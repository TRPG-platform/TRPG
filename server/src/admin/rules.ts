// 管理後台（#256）不用資料庫的小工具：檢查輸入、算房間最後活動
import { ADMIN_INACTIVE_DAYS, ADMIN_REASON_MAX_LENGTH } from '@takoyaki/shared';
import { validationError } from '../errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 原因：去掉前後空白後 1–200 字（emoji 算 1 個字）；不合回 400，fields.reason 寫原因。 */
export function readReason(body: unknown): string {
  const raw = (body as { reason?: unknown } | undefined)?.reason;
  const reason = typeof raw === 'string' ? raw.trim() : '';
  const length = [...reason].length;
  if (length < 1) throw validationError({ reason: '請填寫原因' });
  if (length > ADMIN_REASON_MAX_LENGTH) {
    throw validationError({ reason: `原因最多 ${ADMIN_REASON_MAX_LENGTH} 個字` });
  }
  return reason;
}

/** ?page=：沒給是 1；要是正整數，不然回 400。 */
export function readPage(value: unknown): number {
  if (value === undefined) return 1;
  if (typeof value !== 'string' || !/^[1-9]\d{0,5}$/.test(value)) {
    throw validationError({ page: '頁數要是正整數' });
  }
  return Number(value);
}

/** ?inactive=：沒給是不篩選；只接受 30。 */
export function readInactive(value: unknown): boolean {
  if (value === undefined) return false;
  if (value === String(ADMIN_INACTIVE_DAYS)) return true;
  throw validationError({ inactive: `只能是 ${ADMIN_INACTIVE_DAYS}` });
}

/** ?q=：去掉前後空白，最多 100 字；沒給是空字串（不篩選）。 */
export function readQuery(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > 100) throw validationError({ q: '搜尋文字最多 100 字' });
  return value.trim();
}

/** 房間最後活動：建立、最新訊息、最新擲骰、最新加入的成員中最晚的。 */
export function latestActivity(createdAt: Date, ...others: (Date | null | undefined)[]): Date {
  return others.reduce<Date>((latest, value) => (value && value > latest ? value : latest), createdAt);
}

/** 超過 30 天沒有活動：最後活動早於現在往前 30 天（剛好 30 天不算）。 */
export function isInactive(lastActivityAt: Date, now: Date): boolean {
  return now.getTime() - lastActivityAt.getTime() > ADMIN_INACTIVE_DAYS * DAY_MS;
}
