import { createHash } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import type { PrismaClient } from './generated/prisma/client.js';
import type { IncomingHttpHeaders } from 'node:http';
import { SEVEN_DAYS_MS, fromNow, setSidCookie } from './auth/rules.js';

const users = new WeakMap<Request, string>();
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean { return UUID_PATTERN.test(value); }

interface CookieSession { id: string; userId: string; token: string; expiresAt: Date }

/** 從 cookie 取出 sid 的原始 token；沒有或格式不對回 null。 */
function sidToken(headers: IncomingHttpHeaders): string | null {
  const part = (headers.cookie ?? '').split(';').map((value) => value.trim())
    .find((value) => value.startsWith('sid='));
  if (!part) return null;
  try { return decodeURIComponent(part.slice(4)) || null; } catch { return null; }
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** 有效的登入狀態：沒過期、帳號沒刪除、沒停權。 */
const validSession = () => ({
  expiresAt: { gt: new Date() },
  user: { deletedAt: null, suspendedAt: null }, // 停權的帳號一律當成沒登入（#256）
});

/** 用 sid cookie 找有效的登入狀態（沒過期、帳號沒刪除、沒停權）。 */
async function findCookieSession(db: PrismaClient, headers: IncomingHttpHeaders): Promise<CookieSession | null> {
  const token = sidToken(headers);
  if (!token) return null;
  const session = await db.session.findFirst({
    where: { tokenHash: hashToken(token), ...validSession() },
    select: { id: true, userId: true, expiresAt: true },
  });
  return session ? { ...session, token } : null;
}

function devHeaderUser(headers: IncomingHttpHeaders): string | null {
  const header = headers['x-dev-user-id'];
  if (process.env.NODE_ENV !== 'production' && process.env.ROOM_DEV_AUTH === 'true' &&
    typeof header === 'string' && isUuid(header)) return header.toLowerCase();
  return null;
}

export async function identifyUser(db: PrismaClient, headers: IncomingHttpHeaders): Promise<string | null> {
  const session = await findCookieSession(db, headers);
  return session ? session.userId : devHeaderUser(headers);
}

/**
 * 一次辨識多條連線的使用者（即時推送用，#259）：不管幾條連線，只查一次資料庫。
 * 回傳順序和 headersList 一樣；認不出來是 null。判斷規則和 identifyUser 相同。
 */
export async function identifyUsers(db: PrismaClient, headersList: readonly IncomingHttpHeaders[]): Promise<(string | null)[]> {
  const hashes = headersList.map((headers) => {
    const token = sidToken(headers);
    return token ? hashToken(token) : null;
  });
  const unique = [...new Set(hashes.filter((hash): hash is string => hash !== null))];
  const sessions = unique.length
    ? await db.session.findMany({ where: { tokenHash: { in: unique }, ...validSession() }, select: { tokenHash: true, userId: true } })
    : [];
  const byHash = new Map(sessions.map((session) => [session.tokenHash, session.userId]));
  return headersList.map((headers, index) => {
    const hash = hashes[index];
    return (hash && byHash.get(hash)) ?? devHeaderUser(headers);
  });
}

// 登入期限：7 天沒有任何操作才過期。每次 HTTP 請求都把期限延長成「現在起 7 天」，cookie 也跟著延長。
// 距離上次延長不到 1 小時就不再寫資料庫，避免每個請求都多一次寫入。
// Socket.IO 沒辦法設 cookie，所以只在 HTTP 請求延長。
const EXTEND_INTERVAL_MS = 60 * 60 * 1000;

async function extendSession(db: PrismaClient, session: CookieSession, res: Response): Promise<void> {
  if (!(session.expiresAt instanceof Date)) return;
  if (session.expiresAt.getTime() - Date.now() > SEVEN_DAYS_MS - EXTEND_INTERVAL_MS) return;
  try {
    // 加上「還沒過期」條件：剛好在這之間登出的 session 不會被延長回來
    const { count } = await db.session.updateMany({
      where: { id: session.id, expiresAt: { gt: new Date() } },
      data: { expiresAt: fromNow(SEVEN_DAYS_MS), lastSeenAt: new Date() },
    });
    if (count > 0) setSidCookie(res, session.token);
  } catch {
    // 延長失敗不影響這次操作，下一個請求會再試
  }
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
  return async (req, res, next) => {
    try {
      const session = await findCookieSession(db, req.headers);
      const userId = session ? session.userId : devHeaderUser(req.headers);
      if (userId) users.set(req, userId);
      if (session) await extendSession(db, session, res);
      next();
    } catch (error) { next(error); }
  };
}
