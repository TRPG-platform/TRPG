// ============================================================
// 共用：登入身分、房間成員檢查、GM 檢查、UUID 格式、文字欄位檢查
// 錯誤格式和錯誤處理用 ① 帳號組的 errors.ts（ApiError、errorHandler），第五組不另外做
// ============================================================
import type { Request, Response, NextFunction } from 'express';
import { ApiError } from '../errors.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { RoomRules } from './permissions.js';
import { getRoomAccess } from './other-groups.js';
import { getCurrentUserId } from '../currentUser.js';

/** 是不是 UUID 格式。資料庫的 id 都是 UUID，格式不對直接擋掉，不送進資料庫（不然 PostgreSQL 會報錯變成 500） */
export function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/** 通過 requireMember 之後，每個路由都拿得到這些資料 */
export interface RoomContext {
  /** 房間的 UUID（資料庫用）；網址上的是房號 */
  roomId: string;
  userId: string;
  isGm: boolean;
  rules: RoomRules;
}

export function roomContext(res: Response): RoomContext {
  return res.locals.room as RoomContext;
}

/**
 * 檢查「你是誰」和「你是不是這個房間的成員」。網址上是房號（例如 A7F3K9），這裡換成房間的 UUID。
 * ⚠️ 假登入：用 header x-dev-user-id（使用者的 UUID）代表目前使用者，只在開發時用；
 *    正式環境（NODE_ENV=production）一律不接受（AGENTS.md 12.6、後端共用規格 一.3）。
 *    TODO(#121、#128 合併後)：改成 currentUser.ts 的 getCurrentUserId／requireAuth，不在這裡自己讀 header。
 */
export function requireMember(prisma: PrismaClient) {
  return async (req: Request<{ roomCode: string }>, res: Response, next: NextFunction) => {
    const userId = getCurrentUserId(req);
    if (!userId) throw new ApiError(401, 'unauthorized', '請先登入');
    if (!isUuid(userId)) throw new ApiError(400, 'validation', 'x-dev-user-id 要是使用者的 UUID');

    // 房間和成員是 ④ 房間大廳的資料，透過 other-groups.ts 問
    const access = await getRoomAccess(prisma, req.params.roomCode, userId);
    if (!access) throw new ApiError(404, 'not-found', '找不到這個房間');
    if (!access.isMember) throw new ApiError(403, 'forbidden', '你不是這個房間的成員');
    if (access.status === 'ended' && req.method !== 'GET' && req.method !== 'HEAD') {
      throw new ApiError(409, 'conflict', '房間已結束，無法繼續操作');
    }

    res.locals.room = {
      roomId: access.roomId,
      userId,
      isGm: userId === access.rules.gmId,
      rules: access.rules,
    } satisfies RoomContext;
    next();
  };
}

export function requireGm(ctx: RoomContext) {
  if (!ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以這樣做');
}

/** 檢查文字欄位：去掉前後空白後不能是空的、不能超過 max 字 */
export function checkText(value: unknown, max: number, tooLongMessage: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, 'validation', '內容不能是空的');
  }
  const text = value.trim();
  if (text.length > max) throw new ApiError(400, 'validation', tooLongMessage);
  return text;
}
