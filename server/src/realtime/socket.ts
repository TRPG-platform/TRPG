import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { RealtimePreviewEvent } from '@takoyaki/shared';
import { identifyUser } from '../currentUser.js';
import type { Message } from '../game-interaction/types.js';
import type { DiceRoll } from '../game-interaction/types.js';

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

/** 已儲存的聊天通知，私訊只送發送者與收件者。 */
export async function publishMessage(
  io: Server,
  db: PrismaClient,
  type: 'message.created' | 'message.updated' | 'message.deleted',
  message: Message,
) {
  const listeners = await io.in(`room:${message.roomId}`).fetchSockets();
  for (const listener of listeners) {
    try {
      const userId = await identifyUser(db, listener.handshake.headers);
      const roomId = userId && await activeMember(db, listener.data.roomCode, userId);
      if (!userId || userId !== listener.data.userId || roomId !== message.roomId) {
        listener.disconnect();
        continue;
      }
      if (message.channel === 'whisper' && userId !== message.senderId && userId !== message.recipientId) continue;
      listener.emit('room.event', { type, version: 0, payload: message });
    } catch { listener.disconnect(); }
  }
}

/** 每位接收者各自過濾暗骰結果後再推送。 */
export async function publishDice(
  io: Server,
  db: PrismaClient,
  roomId: string,
  viewFor: (userId: string) => DiceRoll,
) {
  const listeners = await io.in(`room:${roomId}`).fetchSockets();
  for (const listener of listeners) {
    try {
      const userId = await identifyUser(db, listener.handshake.headers);
      const memberRoom = userId && await activeMember(db, listener.data.roomCode, userId);
      if (!userId || userId !== listener.data.userId || memberRoom !== roomId) {
        listener.disconnect();
        continue;
      }
      listener.emit('room.event', { type: 'dice.rolled', version: 0, payload: viewFor(userId) });
    } catch { listener.disconnect(); }
  }
}

/** 房間狀態變更後，通知仍是成員的使用者重新讀取最新狀態。 */
export async function publishRoomChange(io: Server, db: PrismaClient, code: string) {
  const room = await db.room.findFirst({
    where: { roomCode: code, deletedAt: null },
    select: { id: true, roomCode: true, status: true, version: true },
  });
  if (!room) return;
  const listeners = await io.in(`room:${room.id}`).fetchSockets();
  for (const listener of listeners) {
    try {
      const userId = await identifyUser(db, listener.handshake.headers);
      const member = userId && await db.roomMember.findUnique({
        where: { roomId_userId: { roomId: room.id, userId } },
        select: { userId: true },
      });
      if (!userId || userId !== listener.data.userId || !member) {
        listener.disconnect();
        continue;
      }
      listener.emit('room.event', {
        type: 'room.updated',
        version: room.version,
        payload: { roomCode: room.roomCode, status: room.status },
      });
      if (room.status === 'ended') listener.disconnect();
    } catch { listener.disconnect(); }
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

  io.on('connection', (socket) => {
    const channel = `room:${socket.data.roomId}`;
    const hasOtherConnection = () => [...(io.sockets.adapter.rooms.get(channel) ?? [])]
      .some((id) => id !== socket.id && io.sockets.sockets.get(id)?.data.userId === socket.data.userId);
    void socket.join(channel);
    if (!hasOtherConnection()) socket.to(channel).emit('presence.changed');
    socket.on('disconnect', () => {
      if (!hasOtherConnection()) io.to(channel).emit('presence.changed');
    });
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
        const listeners = await io.in(`room:${roomId}`).fetchSockets();
        for (const listener of listeners) {
          const listenerId = await identifyUser(db, listener.handshake.headers);
          const allowed = listenerId && await activeMember(db, socket.data.roomCode, listenerId);
          if (!listenerId || listenerId !== listener.data.userId || allowed !== roomId) {
            listener.disconnect();
            continue;
          }
          listener.emit('room.event', event);
        }
        reply({ ok: true });
      } catch { reply({ ok: false, code: 'internal' }); }
    });
  });
  return io;
}
