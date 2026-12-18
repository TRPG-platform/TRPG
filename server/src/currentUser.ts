import { createHash } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import type { PrismaClient } from './generated/prisma/client.js';
import type { IncomingHttpHeaders } from 'node:http';

const users = new WeakMap<Request, string>();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean { return UUID_PATTERN.test(value); }

export async function identifyUser(db: PrismaClient, headers: IncomingHttpHeaders): Promise<string | null> {
  const part = (headers.cookie ?? '').split(';').map((value) => value.trim())
    .find((value) => value.startsWith('sid='));
  if (part) {
    let token: string | undefined;
    try { token = decodeURIComponent(part.slice(4)); } catch { token = undefined; }
    if (token) {
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const session = await db.session.findFirst({
        where: { tokenHash, expiresAt: { gt: new Date() }, user: { deletedAt: null, suspendedAt: null } }, // 停權的帳號一律當成沒登入（#256）
        select: { userId: true },
      });
      if (session) return session.userId;
    }
  }
  const header = headers['x-dev-user-id'];
  if (process.env.NODE_ENV !== 'production' && process.env.ROOM_DEV_AUTH === 'true' &&
    typeof header === 'string' && isUuid(header)) return header.toLowerCase();
  return null;
}

/** 測試身分需明確開啟，正式環境永不接受。 */
export function getCurrentUserId(req: Request): string | null {
  const verified = users.get(req);
  if (verified) return verified;
  if (process.env.NODE_ENV !== 'production' && process.env.ROOM_DEV_AUTH === 'true') {
    const id = req.get('X-Dev-User-Id');
    if (id && isUuid(id)) return id.toLowerCase();
  }
  return null;
}

/** 登入 cookie 只存原始 token，資料庫查詢使用 SHA-256。 */
export function resolveCurrentUser(db: PrismaClient): RequestHandler {
  return async (req, _res, next) => {
    try {
      const userId = await identifyUser(db, req.headers);
      if (userId) users.set(req, userId);
      next();
    } catch (error) { next(error); }
  };
}
