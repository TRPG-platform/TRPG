// 管理後台 API（docs/spectra/changes/admin-console/，#256），全部需要管理員：
//   GET  /api/v1/admin/users?q=&page=             搜尋使用者
//   POST /api/v1/admin/users/:id/suspend          停權，body { reason }
//   POST /api/v1/admin/users/:id/unsuspend        解除停權，body { reason }
//   GET  /api/v1/admin/rooms?inactive=30&page=    等待中和跑團中的房間
//   POST /api/v1/admin/rooms/:roomCode/hide       下架，body { reason }
//   GET  /api/v1/admin/logs?page=                 操作紀錄
import { Router, type Request } from 'express';
import type { Server } from 'socket.io';
import {
  ADMIN_PAGE_SIZE,
  type AdminLogEntry,
  type AdminPage,
  type AdminRoom,
  type AdminUser,
} from '@takoyaki/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import { getCurrentUserId, isUuid } from '../currentUser.js';
import { ApiError } from '../errors.js';
import { endRoom } from '../room-api.js';
import { publishRoomChange } from '../realtime/socket.js';
import { requireAdmin } from './requireAdmin.js';
import { isInactive, latestActivity, readInactive, readPage, readQuery, readReason } from './rules.js';

const ROOM_CODE = /^[A-Z0-9]{6}$/;

const page = <T>(items: T[], current: number, total: number): AdminPage<T> => ({
  items,
  page: current,
  pageSize: ADMIN_PAGE_SIZE,
  total,
});

/** requireAdmin 已經確認過登入，這裡一定拿得到。 */
const adminId = (req: Request) => getCurrentUserId(req) as string;

export function adminRouter(db: PrismaClient): Router {
  const router = Router();
  router.use(requireAdmin(db));

  // ---- 使用者 ----
  router.get('/users', async (req, res) => {
    const q = readQuery(req.query.q);
    const current = readPage(req.query.page);
    const where = {
      deletedAt: null,
      ...(q && {
        OR: [
          { email: { contains: q, mode: 'insensitive' as const } },
          { displayName: { contains: q, mode: 'insensitive' as const } },
        ],
      }),
    };
    const [total, rows] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (current - 1) * ADMIN_PAGE_SIZE,
        take: ADMIN_PAGE_SIZE,
        select: { id: true, email: true, displayName: true, createdAt: true, role: true, suspendedAt: true },
      }),
    ]);
    // 最後活動：這個人所有登入中最新的 last_seen_at；登出或過期後 session 被刪掉就查不到（null）
    const seen = rows.length
      ? await db.session.groupBy({
          by: ['userId'],
          where: { userId: { in: rows.map((row) => row.id) } },
          _max: { lastSeenAt: true },
        })
      : [];
    const items: AdminUser[] = rows.map((row) => ({
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      createdAt: row.createdAt.toISOString(),
      lastActiveAt: seen.find((item) => item.userId === row.id)?._max.lastSeenAt?.toISOString() ?? null,
      isAdmin: row.role === 'admin',
      suspendedAt: row.suspendedAt?.toISOString() ?? null,
    }));
    res.json(page(items, current, total));
  });

  router.post('/users/:id/suspend', async (req, res) => {
    const reason = readReason(req.body);
    const admin = adminId(req);
    const id = String(req.params.id).toLowerCase();
    await db.$transaction(async (tx) => {
      const user = isUuid(id)
        ? await tx.user.findFirst({
            where: { id, deletedAt: null },
            select: { email: true, role: true, suspendedAt: true },
          })
        : null;
      if (!user) throw new ApiError(404, 'not-found', '找不到這個使用者');
      if (id === admin) throw new ApiError(409, 'conflict', '不能停權自己');
      if (user.role === 'admin') throw new ApiError(409, 'conflict', '不能停權管理員');
      if (user.suspendedAt) throw new ApiError(409, 'conflict', '這個帳號已經停權了');
      // 條件寫在 UPDATE 裡：兩位管理員同時按，只有一位會成功
      const updated = await tx.user.updateMany({
        where: { id, deletedAt: null, suspendedAt: null, role: 'user' },
        data: { suspendedAt: new Date() },
      });
      if (!updated.count) throw new ApiError(409, 'conflict', '這個帳號已經停權了');
      await tx.session.deleteMany({ where: { userId: id } }); // 所有裝置下一次請求就是未登入
      await tx.adminLog.create({
        data: { adminId: admin, action: 'suspend_user', targetId: id, targetLabel: user.email, reason },
      });
    });
    res.status(204).end();
  });

  router.post('/users/:id/unsuspend', async (req, res) => {
    const reason = readReason(req.body);
    const admin = adminId(req);
    const id = String(req.params.id).toLowerCase();
    await db.$transaction(async (tx) => {
      const user = isUuid(id)
        ? await tx.user.findFirst({ where: { id, deletedAt: null }, select: { email: true } })
        : null;
      if (!user) throw new ApiError(404, 'not-found', '找不到這個使用者');
      const updated = await tx.user.updateMany({
        where: { id, deletedAt: null, suspendedAt: { not: null } },
        data: { suspendedAt: null },
      });
      if (!updated.count) throw new ApiError(409, 'conflict', '這個帳號沒有停權');
      await tx.adminLog.create({
        data: { adminId: admin, action: 'unsuspend_user', targetId: id, targetLabel: user.email, reason },
      });
    });
    res.status(204).end();
  });

  // ---- 房間 ----
  router.get('/rooms', async (req, res) => {
    const onlyInactive = readInactive(req.query.inactive);
    const current = readPage(req.query.page);
    // 只列等待中、跑團中、沒下架、沒刪除的房間；數量不多，在記憶體裡算最後活動再篩選、排序、分頁
    const rooms = await db.room.findMany({
      where: { status: { in: ['waiting', 'playing'] }, hiddenAt: null, deletedAt: null },
      select: {
        id: true,
        roomCode: true,
        gmId: true,
        scriptId: true,
        status: true,
        maxPlayers: true,
        createdAt: true,
        members: { select: { userId: true, joinedAt: true } },
      },
    });
    const roomIds = rooms.map((room) => room.id);
    const scriptIds = [...new Set(rooms.map((room) => room.scriptId).filter(isUuid))];
    const gmIds = [...new Set(rooms.map((room) => room.gmId))];
    // 訊息和擲骰用 groupBy 取最大值，不用原始 SQL（資料庫時區設定會讓原始 SQL 讀到差 8 小時的時間）
    const [messages, rolls, scripts, gms] = roomIds.length
      ? await Promise.all([
          db.message.groupBy({ by: ['roomId'], where: { roomId: { in: roomIds } }, _max: { createdAt: true } }),
          db.diceRoll.groupBy({ by: ['roomId'], where: { roomId: { in: roomIds } }, _max: { createdAt: true } }),
          db.script.findMany({ where: { id: { in: scriptIds }, deletedAt: null }, select: { id: true, title: true } }),
          db.user.findMany({ where: { id: { in: gmIds }, deletedAt: null }, select: { id: true, displayName: true } }),
        ])
      : [[], [], [], []];
    const now = new Date();
    const listed = rooms
      .map((room) => {
        const lastActivityAt = latestActivity(
          room.createdAt,
          messages.find((item) => item.roomId === room.id)?._max.createdAt,
          rolls.find((item) => item.roomId === room.id)?._max.createdAt,
          ...room.members.map((member) => member.joinedAt),
        );
        const item: AdminRoom = {
          roomCode: room.roomCode,
          scriptTitle: scripts.find((script) => script.id === room.scriptId)?.title ?? null,
          gmDisplayName: gms.find((gm) => gm.id === room.gmId)?.displayName ?? '已刪除的使用者',
          status: room.status as AdminRoom['status'],
          memberCount: room.members.filter((member) => member.userId !== room.gmId).length,
          maxPlayers: room.maxPlayers,
          createdAt: room.createdAt.toISOString(),
          lastActivityAt: lastActivityAt.toISOString(),
        };
        return { item, lastActivityAt };
      })
      .filter(({ lastActivityAt }) => !onlyInactive || isInactive(lastActivityAt, now))
      .sort(
        (a, b) =>
          a.lastActivityAt.getTime() - b.lastActivityAt.getTime() ||
          a.item.roomCode.localeCompare(b.item.roomCode),
      );
    const start = (current - 1) * ADMIN_PAGE_SIZE;
    res.json(page(listed.slice(start, start + ADMIN_PAGE_SIZE).map(({ item }) => item), current, listed.length));
  });

  router.post('/rooms/:roomCode/hide', async (req, res) => {
    const reason = readReason(req.body);
    const admin = adminId(req);
    const roomCode = String(req.params.roomCode).toUpperCase();
    if (!ROOM_CODE.test(roomCode)) throw new ApiError(404, 'not-found', '找不到這個房號');
    await db.$transaction(async (tx) => {
      // 跟房間 API 一樣先鎖住房間，避免 GM 同時解散或開始跑團
      const [room] = await tx.$queryRaw<
        { id: string; status: string; script_id: string; hidden: boolean }[]
      >`SELECT id, status, script_id, hidden_at IS NOT NULL AS hidden FROM rooms WHERE room_code = ${roomCode} AND deleted_at IS NULL FOR UPDATE`;
      if (!room) throw new ApiError(404, 'not-found', '找不到這個房號');
      if (room.hidden) throw new ApiError(409, 'conflict', '這個房間已經下架了');
      if (room.status === 'ended') throw new ApiError(409, 'conflict', '這個房間已經結束了');
      await endRoom(tx, { id: room.id, status: room.status, scriptId: room.script_id });
      await tx.room.update({ where: { id: room.id }, data: { hiddenAt: new Date(), hiddenReason: reason } });
      await tx.adminLog.create({
        data: { adminId: admin, action: 'hide_room', targetId: room.id, targetLabel: roomCode, reason },
      });
    });
    // 和 GM 解散一樣通知房間裡的人（會被帶到遊玩結束頁）；通知失敗不影響已經下架
    const io = req.app.locals.realtime as Server | undefined;
    if (io) {
      try {
        await publishRoomChange(io, db, roomCode);
      } catch {
        console.error('房間通知未能送出，下架已完成');
      }
    }
    res.status(204).end();
  });

  // ---- 操作紀錄 ----
  router.get('/logs', async (req, res) => {
    const current = readPage(req.query.page);
    const [total, rows] = await Promise.all([
      db.adminLog.count(),
      db.adminLog.findMany({
        orderBy: { id: 'desc' },
        skip: (current - 1) * ADMIN_PAGE_SIZE,
        take: ADMIN_PAGE_SIZE,
        select: {
          id: true,
          action: true,
          targetLabel: true,
          reason: true,
          createdAt: true,
          admin: { select: { displayName: true } },
        },
      }),
    ]);
    const items: AdminLogEntry[] = rows.map((row) => ({
      id: row.id.toString(),
      adminDisplayName: row.admin.displayName,
      action: row.action,
      targetLabel: row.targetLabel,
      reason: row.reason,
      createdAt: row.createdAt.toISOString(),
    }));
    res.json(page(items, current, total));
  });

  return router;
}
