import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { RealtimePreviewEvent } from '@takoyaki/shared';
import { identifyUser, identifyUsers } from '../currentUser.js';
import type { Message } from '../game-interaction/types.js';
import type { DiceRoll } from '../game-interaction/types.js';
import { locateBackgrounds } from '../game-interaction/scene-state.js';

const ROOM_CODE = /^[A-Z0-9]{6}$/;

async function activeMember(db: PrismaClient, code: string, userId: string) {
  const room = await db.room.findFirst({
    where: { roomCode: code, deletedAt: null, status: { in: ['waiting', 'playing'] } },
    select: { id: true },
  });
  if (!room) return null;
  const member = await db.roomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
    select: { userId: true },
  });
  return member ? room.id : null;
}

type Listener = Awaited<ReturnType<ReturnType<Server['in']>['fetchSockets']>>[number];

/**
 * 推送前確認房間裡每條連線還有沒有權限收（#259）。
 * 不管房間裡有幾條連線，固定查 3 次資料庫：登入狀態、房間、成員，不再每條連線各查一次。
 * 每次推送都重新確認，所以登出、被踢、離開、房間結束後，下一次推送就收不到（開發注意事項「被移出房間的人，伺服器要立刻停止推送」）。
 * activeOnly：房間要是等待中或跑團中（聊天、擲骰）；房間狀態通知不檢查，結束的房間也要通知到。
 */
async function checkListeners(io: Server, db: PrismaClient, roomId: string, activeOnly: boolean) {
  const listeners = await io.in(`room:${roomId}`).fetchSockets();
  if (!listeners.length) return [];
  const userIds = await identifyUsers(db, listeners.map((listener) => listener.handshake.headers));
  const known = [...new Set(userIds.filter((id): id is string => id !== null))];
  const [room, members] = await Promise.all([
    activeOnly
      ? db.room.findFirst({ where: { id: roomId, deletedAt: null, status: { in: ['waiting', 'playing'] } }, select: { id: true } })
      : Promise.resolve({ id: roomId }),
    known.length
      ? db.roomMember.findMany({ where: { roomId, userId: { in: known } }, select: { userId: true } })
      : Promise.resolve([]),
  ]);
  const memberIds = new Set(members.map((member) => member.userId));
  return listeners.map((listener: Listener, index) => {
    const userId = userIds[index];
    const isSameUser = userId !== null && userId === listener.data.userId;
    return { listener, userId, isSameUser, allowed: !!room && isSameUser && memberIds.has(userId) };
  });
}

/**
 * 已儲存的聊天通知，私訊只送發送者與收件者。
 * 主要頻道的新訊息另外帶 isSameScene：接收者和發言者是不是在同一個場景，前端用來決定要不要顯示立繪（#213）。
 * NPC 由 GM 發言，以 GM 正在看的場景為準。只回答是或不是，不透露發言者在哪裡。
 */
export async function publishMessage(
  io: Server,
  db: PrismaClient,
  type: 'message.created' | 'message.updated' | 'message.deleted',
  message: Message,
) {
  const checked = await checkListeners(io, db, message.roomId, true);
  const allowed = checked.filter((item) => item.allowed);
  for (const item of checked) if (!item.allowed) item.listener.disconnect();
  const hasPortrait = type === 'message.created' && message.channel === 'main';
  // 場景讀不到時，當成不同場景（不顯示立繪），不影響聊天通知
  let sceneOf: ((userId: string) => string | null) | null = null;
  if (hasPortrait) {
    try { sceneOf = await locateBackgrounds(db, message.roomId, [message.senderId, ...allowed.map((item) => item.userId as string)]); }
    catch { sceneOf = null; }
  }
  const speakerScene = sceneOf?.(message.senderId);
  for (const { listener, userId } of allowed) {
    if (message.channel === 'whisper' && userId !== message.senderId && userId !== message.recipientId) continue;
    const scene = hasPortrait
      ? { isSameScene: !!sceneOf && speakerScene === sceneOf(userId as string) }
      : {};
    listener.emit('room.event', { type, version: 0, payload: message, ...scene });
  }
}

/** 每位接收者各自過濾暗骰結果後再推送。 */
export async function publishDice(
  io: Server,
  db: PrismaClient,
  roomId: string,
  viewFor: (userId: string) => DiceRoll,
) {
  for (const { listener, userId, allowed } of await checkListeners(io, db, roomId, true)) {
    if (!allowed) { listener.disconnect(); continue; }
    try { listener.emit('room.event', { type: 'dice.rolled', version: 0, payload: viewFor(userId as string) }); }
    catch { listener.disconnect(); }
  }
}

/** 房間狀態變更後，通知仍是成員的使用者重新讀取最新狀態。kickedUserId：剛被 GM 踢除的人，斷線前先告訴他原因。 */
export async function publishRoomChange(io: Server, db: PrismaClient, code: string, kickedUserId?: string) {
  const room = await db.room.findFirst({
    where: { roomCode: code, deletedAt: null },
    select: { id: true, roomCode: true, status: true, version: true },
  });
  if (!room) return;
  for (const { listener, userId, isSameUser, allowed } of await checkListeners(io, db, room.id, false)) {
    if (!allowed) {
      if (isSameUser && userId === kickedUserId) {
        listener.emit('room.event', { type: 'room.kicked', version: room.version, payload: { roomCode: room.roomCode } });
      }
      listener.disconnect();
      continue;
    }
    listener.emit('room.event', {
      type: 'room.updated',
      version: room.version,
      payload: { roomCode: room.roomCode, status: room.status },
    });
    if (room.status === 'ended') listener.disconnect();
  }
}

/** #150 預覽用連線；正式訊息仍走資料庫 API，不將測試事件當成聊天紀錄。 */
export function attachRealtime(server: HttpServer, db: PrismaClient) {
  const io = new Server(server, { maxHttpBufferSize: 16_384 });
  io.use(async (socket, next) => {
    try {
      const input = socket.handshake.auth?.roomCode;
      const code = typeof input === 'string' ? input.trim().toUpperCase() : '';
      const userId = await identifyUser(db, socket.handshake.headers);
      if (!userId || !ROOM_CODE.test(code)) return next(new Error('forbidden'));
      const roomId = await activeMember(db, code, userId);
      if (!roomId) return next(new Error('forbidden'));
      socket.data.userId = userId;
      socket.data.roomId = roomId;
      socket.data.roomCode = code;
      return next();
    } catch { return next(new Error('connection-failed')); }
  });

  // 連線變動可能早於上一次權限查詢完成，只送最後一次名單。
  const grace = new Map<string, Map<string, NodeJS.Timeout>>();
  const pending = new Map<string, symbol>();
  async function publishPresence(roomId: string) {
    const revision = Symbol();
    pending.set(roomId, revision);
    try {
      if (!io.sockets.adapter.rooms.get('room:' + roomId)) return;
      // 和推送一樣一次查完（#259）；登入狀態不對的斷線，不是成員的只是不算在線
      // 解散時由 publishRoomChange 先送 ended，再逐一斷線。
      const checked = await checkListeners(io, db, roomId, true);
      for (const item of checked) if (!item.isSameUser) item.listener.disconnect();
      const listeners = checked.filter((item) => item.allowed).map((item) => item.listener);
      if (pending.get(roomId) !== revision) return;
      const online = [...new Set(listeners.flatMap((peer) => peer ? [peer.data.userId] : []))];
      online.push(...(grace.get(roomId)?.keys() ?? []));
      for (const peer of listeners) peer?.emit('room.presence', online);
    } catch {
      console.error('無法更新房間在線名單');
    } finally {
      if (pending.get(roomId) === revision) pending.delete(roomId);
    }
  }

  io.on('connection', (socket) => {
    const roomId: string = socket.data.roomId;
    const userId: string = socket.data.userId;
    const channel = 'room:' + roomId;
    const clearGrace = () => {
      const timers = grace.get(roomId);
      clearTimeout(timers?.get(userId));
      timers?.delete(userId);
      if (!timers?.size) grace.delete(roomId);
    };
    const hasOtherConnection = () => [...(io.sockets.adapter.rooms.get(channel) ?? [])]
      .some((id) => id !== socket.id && io.sockets.sockets.get(id)?.data.userId === userId);
    clearGrace();
    void socket.join(channel);
    if (!hasOtherConnection()) socket.to(channel).emit('presence.changed');
    socket.on('disconnect', (reason) => {
      const ids = io.sockets.adapter.rooms.get(channel);
      const stillOnline = [...(ids ?? [])].some((id) => io.sockets.sockets.get(id)?.data.userId === userId);
      if (!stillOnline && reason !== 'server namespace disconnect' && reason !== 'server shutting down') {
        const timers = grace.get(roomId) ?? new Map<string, NodeJS.Timeout>();
        grace.set(roomId, timers);
        timers.set(userId, setTimeout(() => {
          clearGrace();
          io.to(channel).emit('presence.changed');
          void publishPresence(roomId);
        }, 10_000).unref());
      }
      void publishPresence(roomId);
    });
    void publishPresence(roomId);
    socket.on('preview.message', async (input: unknown, acknowledge?: (value: { ok: boolean; code?: string }) => void) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
      try {
        const userId = await identifyUser(db, socket.handshake.headers);
        const roomId = userId && await activeMember(db, socket.data.roomCode, userId);
        if (!userId || !roomId || userId !== socket.data.userId || roomId !== socket.data.roomId) {
          reply({ ok: false, code: 'forbidden' });
          socket.disconnect();
          return;
        }
        const text = typeof input === 'string' ? input.trim() : '';
        if (!text || text.length > 500) { reply({ ok: false, code: 'validation' }); return; }
        const event: RealtimePreviewEvent = { type: 'preview.message', version: 0, payload: { senderId: userId, text } };
        for (const { listener, allowed } of await checkListeners(io, db, roomId, true)) {
          if (allowed) listener.emit('room.event', event);
          else listener.disconnect();
        }
        reply({ ok: true });
      } catch { reply({ ok: false, code: 'internal' }); }
    });
  });
  return io;
}
