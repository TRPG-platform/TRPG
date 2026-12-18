import type { RequestHandler } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { getCurrentUserId } from '../currentUser.js';
import { ApiError } from '../errors.js';

/**
 * 管理後台（#256）的每一支 API 都先經過這裡：沒登入 401、不是管理員 403。
 * 每次請求都查資料庫，把 role 改回 user 下一次請求就生效。
 */
export function requireAdmin(db: PrismaClient): RequestHandler {
  return async (req, _res, next) => {
    try {
      const userId = getCurrentUserId(req);
      if (!userId) throw new ApiError(401, 'unauthorized', '請先登入');
      const user = await db.user.findFirst({
        where: { id: userId, deletedAt: null, suspendedAt: null },
        select: { role: true },
      });
      if (user?.role !== 'admin') throw new ApiError(403, 'forbidden', '只有管理員可以使用');
      next();
    } catch (error) {
      next(error);
    }
  };
}
