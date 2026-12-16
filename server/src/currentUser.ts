import { createHash } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import type { PrismaClient } from './generated/prisma/client.js';
import type { IncomingHttpHeaders } from 'node:http';

import { ApiError } from './errors.js';

export const teamEmails = ['testgm', 'testpl1', 'testpl2', 'testpl3', 'testpl4']
  .map((name) => name + '@team.example.test');
export const teamOnly = () => process.env.TEAM_TEST_ONLY === 'true';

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
        where: { tokenHash, expiresAt: { gt: new Date() }, user: { deletedAt: null } },
        select: { userId: true, ...(teamOnly() ? { user: { select: { email: true } } } : {}) },
      });
      if (session && (!teamOnly() || teamEmails.includes(session.user.email))) return session.userId;
    }
  }
  const header = headers['x-dev-user-id'];
  if (!teamOnly() && process.env.NODE_ENV !== 'production' && process.env.ROOM_DEV_AUTH === 'true' &&
    typeof header === 'string' && isUuid(header)) return header.toLowerCase();
  return null;
}

/** 測試身分需明確開啟，正式環境永不接受。 */
export function getCurrentUserId(req: Request): string | null {
  const verified = users.get(req);
  if (verified) return verified;
  if (!teamOnly() && process.env.NODE_ENV !== 'production' && process.env.ROOM_DEV_AUTH === 'true') {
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

// 組員站的所有 HTTP 路由（包含素材）共用登入檢查。Socket.IO 也透過 identifyUser 驗證。
export const teamAccess: RequestHandler = (req, res, next) => {
  if (!teamOnly()) return next();
  // 組員站只能用測試帳號：Google、Discord 按鈕是整頁跳轉，轉回登入頁顯示「尚未開放」，不要停在錯誤碼
  const social = req.method === 'GET' ? /^\/api\/v1\/auth\/(google|discord)\/?$/.exec(req.path)?.[1] : undefined;
  if (social) return res.redirect(`/login?${social}=unavailable`);
  if (req.method === 'GET' && req.path === '/api/health') return next();
  if (req.method === 'POST' && ['/api/v1/auth/login', '/api/v1/auth/logout'].includes(req.path)) return next();
  // 綠界的付款通知（伺服器打來，靠檢查碼驗證）與付完導回（只轉址）都不會帶登入 cookie
  if (req.method === 'POST' && ['/api/v1/donations/ecpay/notify', '/api/v1/donations/ecpay/return'].includes(req.path)) return next();
  if (!getCurrentUserId(req)) return next(new ApiError(401, 'unauthorized', '請先登入組員測試帳號'));
  if (/^\/api\/v1\/auth(?:\/|$)/i.test(req.path) && !req.path.startsWith('/api/v1/auth/me/') && req.path !== '/api/v1/auth/me') {
    return next(new ApiError(403, 'team-only', '組員站僅提供指定帳號登入'));
  }
  next();
};
