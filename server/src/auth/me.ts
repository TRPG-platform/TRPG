// 帳號設定 API：都在 /api/v1/auth/me 底下，一定要登入（帳號設定頁用）
//   PATCH  /                改暱稱
//   PUT    /avatar          上傳頭像（multipart，欄位 avatar）
//   DELETE /avatar          移除頭像
//   GET    /rooms           等待中或跑團中、我是 GM 或玩家的房間（刪除帳號彈窗用）
//   PUT    /password        修改密碼（要目前密碼；成功後登出其他裝置）
//   GET    /sessions        登入中的裝置
//   DELETE /sessions/:id    登出某一台（不能是目前這台）
//   DELETE /sessions?others=true  登出目前這台以外的全部
//   DELETE /                刪除帳號（連同角色卡、劇本、房間一起處理，見最下面）
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { Router, type Request, type Response } from 'express';
import type { Server } from 'socket.io';
import type { AccountRoom, AccountSession } from '@takoyaki/shared';
import { Prisma } from '../generated/prisma/client.js';
import { db } from '../db.js';
import { ApiError } from '../errors.js';
import { getCurrentUserId, isUuid } from '../currentUser.js';
import { softDeleteCharactersOfOwner } from '../characters/accountDeletion.js';
import { softDeleteScriptsOfOwner } from '../scripts/accountDeletion.js';
import { leaveRoomsOfDeletedUser } from '../rooms/accountDeletion.js';
import { publishRoomChange } from '../realtime/socket.js';
import { deleteAvatar, saveAvatar } from './avatarStorage.js';
import { loginWaitSeconds } from './loginLimit.js';
import {
  DISPLAY_NAME_MESSAGE,
  clearSidCookie,
  MAX_AVATAR_BYTES,
  PASSWORD_RULE_MESSAGE,
  describeDevice,
  detectAvatarType,
  hashToken,
  isValidPassword,
  meSelect,
  normalizeDisplayName,
  readSid,
  toMe,
} from './rules.js';

export const meRouter = Router();

// ---- 小工具 ----

const unauthorized = () => new ApiError(401, 'unauthorized', '請先登入');

// 前端會直接顯示 message，所以 message 放具體原因，不用通用的「輸入有誤」
const fieldError = (field: string, message: string) =>
  new ApiError(400, 'validation', message, { [field]: message });

// 目前登入的人（照共用規格 12.6 用 currentUser.ts），沒登入丟 401
function requireUserId(req: Request): string {
  const userId = getCurrentUserId(req);
  if (!userId) throw unauthorized();
  return userId;
}

// Prisma P2025＝找不到要更新的那一筆（例如帳號已刪除）
const isNotFound = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025';

// 只更新沒刪除的帳號；帳號不在了就當沒登入
async function updateMe(userId: string, data: Prisma.UserUpdateInput) {
  try {
    return await db.user.update({ where: { id: userId, deletedAt: null }, data, select: meSelect });
  } catch (err) {
    if (isNotFound(err)) throw unauthorized();
    throw err;
  }
}

// 這次請求的登入狀態（cookie 的 token 雜湊）；用 X-Dev-User-Id 測試時沒有
function currentTokenHash(req: Request): string | null {
  const token = readSid(req);
  return token ? hashToken(token) : null;
}

// 頭像先放記憶體（最多 5 MB），檢查過格式才寫進硬碟
const readAvatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1 },
}).single('avatar');

function receiveAvatar(req: Request, res: Response): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    readAvatarUpload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        const message = err.code === 'LIMIT_FILE_SIZE' ? '頭像不能超過 5 MB' : '請只上傳一張圖片';
        reject(fieldError('avatar', message));
      } else if (err) {
        reject(err);
      } else if (!req.file) {
        reject(fieldError('avatar', '請選擇要上傳的圖片'));
      } else {
        resolve(req.file.buffer);
      }
    });
  });
}

// ---- PATCH /api/v1/auth/me 改暱稱 ----
meRouter.patch('/', async (req, res) => {
  const userId = requireUserId(req);
  const displayName = normalizeDisplayName(req.body?.displayName);
  if (!displayName) throw fieldError('displayName', DISPLAY_NAME_MESSAGE);
  res.json(toMe(await updateMe(userId, { displayName })));
});

// ---- PUT /api/v1/auth/me/avatar 上傳頭像 ----
meRouter.put('/avatar', async (req, res) => {
  const userId = requireUserId(req);
  const data = await receiveAvatar(req, res);
  const extension = detectAvatarType(data);
  if (!extension) throw fieldError('avatar', '頭像只能是 JPG、PNG 或 WebP');

  const old = await db.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { avatarUrl: true },
  });
  if (!old) throw unauthorized();

  const avatarUrl = await saveAvatar(data, extension);
  let me;
  try {
    me = await updateMe(userId, { avatarUrl });
  } catch (err) {
    await deleteAvatar(avatarUrl); // 資料庫沒改成功，新檔也不要留
    throw err;
  }
  await deleteAvatar(old.avatarUrl); // 換新頭像後舊檔刪掉
  res.json(toMe(me));
});

// ---- DELETE /api/v1/auth/me/avatar 移除頭像 ----
meRouter.delete('/avatar', async (req, res) => {
  const userId = requireUserId(req);
  const old = await db.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { avatarUrl: true },
  });
  if (!old) throw unauthorized();
  const me = await updateMe(userId, { avatarUrl: null });
  await deleteAvatar(old.avatarUrl);
  res.json(toMe(me));
});

// ---- GET /api/v1/auth/me/rooms 我在的房間（等待中、跑團中） ----
// 只讀房間組的表；房名用劇本名稱（跟房間大廳一樣）
meRouter.get('/rooms', async (req, res) => {
  const userId = requireUserId(req);
  const rooms = await db.room.findMany({
    where: {
      deletedAt: null,
      status: { in: ['waiting', 'playing'] },
      OR: [{ gmId: userId }, { members: { some: { userId } } }],
    },
    orderBy: { createdAt: 'desc' },
    select: { roomCode: true, gmId: true, scriptId: true },
  });

  const scriptIds = [...new Set(rooms.map((room) => room.scriptId).filter(isUuid))];
  const scripts = scriptIds.length
    ? await db.script.findMany({
        where: { id: { in: scriptIds } },
        select: { id: true, title: true },
      })
    : [];
  const titles = new Map(scripts.map((script) => [script.id, script.title]));

  const body: AccountRoom[] = rooms.map((room) => ({
    id: room.roomCode,
    title: titles.get(room.scriptId) || `房間 ${room.roomCode}`,
    role: room.gmId === userId ? 'gm' : 'pl',
  }));
  res.json(body);
});

// ---- PUT /api/v1/auth/me/password 修改密碼 ----
meRouter.put('/password', async (req, res) => {
  const userId = requireUserId(req);
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || currentPassword === '') {
    throw fieldError('currentPassword', '請輸入目前密碼');
  }
  if (!isValidPassword(newPassword)) throw fieldError('newPassword', PASSWORD_RULE_MESSAGE);

  const user = await db.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { email: true, passwordHash: true },
  });
  if (!user) throw unauthorized();
  // 只用 Google 登入的人沒有密碼（#207）：先請他用「忘記密碼」設一組（自己設密碼另開票）
  if (!user.passwordHash) {
    throw new ApiError(400, 'no-password', '此帳號沒有設定密碼，請用「忘記密碼」設定');
  }

  // 次數限制跟登入共用：15 分鐘內已經猜錯 5 次 → 429，連密碼都不比對
  const wait = await loginWaitSeconds(user.email);
  if (wait > 0) {
    res.set('Retry-After', String(wait));
    throw new ApiError(429, 'rate-limited', '請稍後再試');
  }

  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    await db.loginAttempt.create({ data: { email: user.email, ip: req.ip ?? null } });
    throw new ApiError(400, 'wrong-password', '目前密碼錯誤', { currentPassword: '目前密碼錯誤' });
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const tokenHash = currentTokenHash(req);
  // 同一個交易：改密碼、登出其他裝置（目前這台留著）、清掉猜錯紀錄
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }), // updatedAt 自動更新
    db.session.deleteMany({
      where: { userId, ...(tokenHash && { tokenHash: { not: tokenHash } }) },
    }),
    db.loginAttempt.deleteMany({ where: { email: user.email } }),
  ]);
  res.status(204).end();
});

// ---- GET /api/v1/auth/me/sessions 登入中的裝置 ----
// 目前這台排第一，其他照最後使用時間由新到舊
meRouter.get('/sessions', async (req, res) => {
  const userId = requireUserId(req);
  const tokenHash = currentTokenHash(req);
  const rows = await db.session.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: 'desc' },
    select: { id: true, tokenHash: true, userAgent: true, lastSeenAt: true },
  });
  const body: AccountSession[] = rows
    .map((row) => ({
      id: row.id,
      device: describeDevice(row.userAgent),
      lastSeenAt: row.lastSeenAt.toISOString(),
      isCurrent: row.tokenHash === tokenHash,
    }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent)); // sort 不會打亂其他的順序
  res.json(body);
});

// ---- DELETE /api/v1/auth/me/sessions?others=true 登出其他裝置 ----
meRouter.delete('/sessions', async (req, res) => {
  const userId = requireUserId(req);
  if (req.query.others !== 'true') throw fieldError('others', '請指定要登出哪些裝置');
  const tokenHash = currentTokenHash(req);
  await db.session.deleteMany({
    where: { userId, ...(tokenHash && { tokenHash: { not: tokenHash } }) },
  });
  res.status(204).end();
});

// ---- DELETE /api/v1/auth/me/sessions/:id 登出某一台 ----
meRouter.delete('/sessions/:id', async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.params;
  const notFound = () => new ApiError(404, 'not-found', '找不到這台裝置');
  if (!isUuid(id)) throw notFound();

  const session = await db.session.findFirst({
    where: { id, userId },
    select: { tokenHash: true },
  });
  if (!session) throw notFound(); // 別人的裝置也當作找不到
  if (session.tokenHash === currentTokenHash(req)) {
    throw fieldError('id', '不能登出目前這台裝置，請用頭像選單的「登出」');
  }
  await db.session.deleteMany({ where: { id, userId } });
  res.status(204).end();
});

// ---- DELETE /api/v1/auth/me 刪除帳號 ----
// 後端共用規格三.3、user-account「Account settings」：
//   - 帳號軟刪除（填 deletedAt）；Email 留著，刪除過的信箱不能再註冊
//   - 角色卡、劇本跟著軟刪除（各組提供的函式）
//   - 擔任 GM 的房間結束、以玩家加入的房間移出成員（房間組的函式）
//   - 聊天訊息、擲骰紀錄留著，發送者在房間裡顯示「已刪除的使用者」
//   - 所有裝置登出；頭像檔案刪掉
// 全部在同一個交易裡，一起成功或一起失敗。
meRouter.delete('/', async (req, res) => {
  const userId = requireUserId(req);
  const deletedAt = new Date();

  const { avatarUrl, roomCodes } = await db.$transaction(async (tx) => {
    // 先鎖住帳號那一列：同時按兩次刪除時，第二次會等第一次做完，再看到已刪除
    const [user] = await tx.$queryRaw<{ avatar_url: string | null }[]>`
      SELECT avatar_url FROM users WHERE id = ${userId}::uuid AND deleted_at IS NULL FOR UPDATE`;
    if (!user) throw unauthorized();

    const affectedRooms = await leaveRoomsOfDeletedUser(tx, userId);
    await softDeleteCharactersOfOwner(tx, userId, deletedAt);
    await softDeleteScriptsOfOwner(tx, userId, deletedAt);
    await tx.user.update({ where: { id: userId }, data: { deletedAt, avatarUrl: null } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    return { avatarUrl: user.avatar_url, roomCodes: affectedRooms };
  });

  await deleteAvatar(avatarUrl);
  clearSidCookie(res);
  res.status(204).end();

  // 通知受影響房間裡的人；資料已經存好，通知失敗不影響刪除結果
  const io = req.app.locals.realtime as Server | undefined;
  if (!io) return;
  for (const code of roomCodes) {
    try {
      await publishRoomChange(io, db, code);
    } catch {
      console.error('房間通知未能送出，資料已儲存');
    }
  }
});
