// ============================================================
// 訊息 API：主要頻道、場外、私訊
//
//   GET    /api/v1/rooms/:roomCode/messages?channel=main|ooc&before=<id>&limit=50
//   GET    /api/v1/rooms/:roomCode/messages?channel=whisper&participants=<a>,<b>&before=<id>&limit=50
//   GET    /api/v1/rooms/:roomCode/messages/speakers     GM 可使用的劇本 NPC
//   POST   /api/v1/rooms/:roomCode/messages              { channel, body, recipientId? }
//   PATCH  /api/v1/rooms/:roomCode/messages/:messageId   { body }
//   DELETE /api/v1/rooms/:roomCode/messages/:messageId
//   GET    /api/v1/rooms/:roomCode/whisper-threads       私訊分頁的對話列表（依對象分開）
//
// id 都是 UUID，沒有先後順序，所以「新到舊」用 createdAt 排，時間一樣再用 id 決定順序。
// ============================================================
import { Router, type Request } from 'express';
import type { Server } from 'socket.io';
import type { PrismaClient, Message as MessageRow, Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../../errors.js'; // ① 帳號組的錯誤格式
import { checkText, isUuid, roomContext, type RoomContext } from '../http.js';
import { canDeleteMessage, canSeeMessage, canWhisper } from '../permissions.js';
import { isRoomMember } from '../other-groups.js'; // 房間成員是 ④ 房間大廳的資料
import type { Message, WhisperThread } from '../types.js';
import { versionedImageUrl } from '../../scripts/script-image-url.js';
import { publishMessage } from '../../realtime/socket.js';

const MAX_MESSAGE_LENGTH = 1000;
const MESSAGES_PER_SECOND = 3;
const PAGE_SIZE = 50;
const CHANNELS = ['main', 'ooc', 'whisper', 'clue'] as const;
/** 由新到舊：先比時間，時間一樣再比 id */
const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.MessageOrderByWithRelationInput[];

/** 分頁：比游標那一則「更舊」的訊息（時間更早，或時間一樣但 id 比較小） */
function olderThan(cursor: { createdAt: Date; id: string }): Prisma.MessageWhereInput {
  return {
    OR: [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ],
  };
}

/** 資料庫的一列 → API 回傳的格式 */
function toMessage(r: MessageRow): Message {
  return {
    id: r.id,
    roomId: r.roomId,
    senderId: r.senderId,
    channel: r.channel as Message['channel'],
    recipientId: r.recipientId,
    speakerNpcId: r.speakerNpcId,
    speakerName: r.speakerName,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    editedAt: r.editedAt ? r.editedAt.toISOString() : null,
    deleted: r.deletedAt !== null,
  };
}

export function messagesRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });
  async function notify(req: Request, type: 'message.created' | 'message.updated' | 'message.deleted', message: Message) {
    const io = req.app.locals.realtime as Server | undefined;
    if (!io) return;
    try { await publishMessage(io, prisma, type, message); }
    catch { console.error('聊天通知未能送出，訊息已儲存'); }
  }

  /** 找到「這個人看得到、還沒刪除」的訊息，否則 404（看不到的私訊也回 404，不透露它存在） */
  async function findVisibleMessage(ctx: RoomContext, messageId: string): Promise<Message> {
    if (!isUuid(messageId)) throw new ApiError(404, 'not-found', '找不到這則訊息');
    const row = await prisma.message.findFirst({ where: { id: messageId, roomId: ctx.roomId } });
    const message = row ? toMessage(row) : null;
    if (!message || !canSeeMessage(ctx.rules, ctx.userId, message)) {
      throw new ApiError(404, 'not-found', '找不到這則訊息');
    }
    if (message.deleted) throw new ApiError(400, 'validation', '訊息已經刪除了');
    return message;
  }

  async function listNpcSpeakers(roomId: string) {
    const room = await prisma.room.findFirst({
      where: { id: roomId, deletedAt: null },
      select: { scriptId: true, gmId: true },
    });
    if (!room) return [];
    const script = await prisma.script.findFirst({
      where: { id: room.scriptId, ownerId: room.gmId, deletedAt: null },
      select: { content: true },
    });
    const content = script?.content;
    if (!content || typeof content !== 'object' || Array.isArray(content) || !Array.isArray(content.npcs)) return [];
    return content.npcs.flatMap((npc) => {
      if (!npc || typeof npc !== 'object' || Array.isArray(npc)) return [];
      const { id, name, imageUrl } = npc;
      if (typeof id !== 'string' || !id || id.length > 200 ||
          typeof name !== 'string' || !name.trim() || name.length > 200) return [];
      return [{ id, name: name.trim(), imageUrl: typeof imageUrl === 'string' ? versionedImageUrl(imageUrl) : null }];
    });
  }

  router.get('/speakers', async (_req, res) => {
    const ctx = roomContext(res);
    if (!ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以讀取 NPC 發言清單');
    res.json(await listNpcSpeakers(ctx.roomId));
  });

  // ---------- 讀歷史訊息（一個分頁一次 50 筆） ----------
  router.get('/', async (req, res) => {
    const ctx = roomContext(res);
    const channel = String(req.query.channel ?? '');
    if (!CHANNELS.includes(channel as (typeof CHANNELS)[number])) {
      throw new ApiError(400, 'validation', 'channel 要是 main、ooc、clue 或 whisper');
    }
    // 分頁游標：before = 目前畫面上最舊那一則的 id，回傳比它更舊的訊息
    let cursor: { createdAt: Date; id: string } | null = null;
    if (req.query.before !== undefined) {
      const before = String(req.query.before);
      cursor = isUuid(before)
        ? await prisma.message.findFirst({
            where: { id: before, roomId: ctx.roomId },
            select: { createdAt: true, id: true },
          })
        : null;
      if (!cursor) throw new ApiError(400, 'validation', 'before 要是這個房間的訊息 id');
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || PAGE_SIZE, 1), PAGE_SIZE);

    // 私訊：一次只讀「兩個人之間」的對話
    let pair: [string, string] | null = null;
    if (channel === 'whisper') {
      const ids = String(req.query.participants ?? '')
        .split(',')
        .filter(Boolean);
      if (ids.length !== 2 || ids[0] === ids[1] || !ids.every(isUuid)) {
        throw new ApiError(400, 'validation', '私訊要用 participants=<a>,<b> 指定對話的兩個人');
      }
      // 只有對話的兩個人能讀（GM 也不能看別人的私訊）
      // 回 404 不回 403：不讓人知道有這段私訊（後端共用規格 四.4）
      if (!ids.includes(ctx.userId)) throw new ApiError(404, 'not-found', '找不到這段私訊');
      pair = [ids[0], ids[1]];
    }

    const rows = await prisma.message.findMany({
      where: {
        roomId: ctx.roomId,
        channel,
        deletedAt: null,
        AND: [
          ...(cursor ? [olderThan(cursor)] : []),
          ...(pair
            ? [
                {
                  OR: [
                    { senderId: pair[0], recipientId: pair[1] },
                    { senderId: pair[1], recipientId: pair[0] },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: NEWEST_FIRST,
      take: limit,
    });
    // 資料庫由新到舊撈最新的 50 筆，回傳前反過來，讓舊的在上面
    res.json(rows.reverse().map(toMessage));
  });

  // ---------- 送出訊息 ----------
  router.post('/', async (req, res) => {
    const ctx = roomContext(res);
    const channel = req.body?.channel;
    if (!CHANNELS.includes(channel))
      throw new ApiError(400, 'validation', 'channel 要是 main、ooc、clue 或 whisper');
    if (channel === 'clue' && !ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以發布線索');
    let speakerNpcId: string | null = null;
    let speakerName: string | null = null;
    if (req.body?.speakerNpcId !== undefined && req.body?.speakerNpcId !== null) {
      if (!ctx.isGm || channel !== 'main') throw new ApiError(403, 'forbidden', '只有 GM 可以在主要頻道使用 NPC 發言');
      const requestedId = req.body.speakerNpcId;
      if (typeof requestedId !== 'string' || !requestedId || requestedId.length > 200) throw new ApiError(400, 'validation', 'NPC 不存在');
      const npc = (await listNpcSpeakers(ctx.roomId)).find((entry) => entry.id === requestedId);
      if (!npc) throw new ApiError(400, 'validation', 'NPC 不存在或名稱無效');
      speakerNpcId = requestedId;
      speakerName = npc.name;
    }
    const body = checkText(
      req.body?.body,
      MAX_MESSAGE_LENGTH,
      `訊息不能超過 ${MAX_MESSAGE_LENGTH} 字`,
    );

    // 私訊：一定要有收件人，收件人要是成員，而且房間設定允許
    let recipientId: string | null = null;
    if (channel === 'whisper') {
      recipientId = req.body?.recipientId ? String(req.body.recipientId) : null;
      if (!recipientId) throw new ApiError(400, 'validation', '私訊要指定收件人');
      if (!isUuid(recipientId))
        throw new ApiError(400, 'validation', 'recipientId 要是使用者的 UUID');
      if (
        !(await isRoomMember(prisma, ctx.roomId, recipientId)) ||
        !canWhisper(ctx.rules, ctx.userId, recipientId)
      ) {
        throw new ApiError(403, 'whisper-not-allowed', '不能私訊這個人');
      }
    }

    // 洗版：每人每秒最多 3 則（三個分頁合計）
    const recent = await prisma.message.count({
      where: {
        roomId: ctx.roomId,
        senderId: ctx.userId,
        createdAt: { gt: new Date(Date.now() - 1000) },
      },
    });
    if (recent >= MESSAGES_PER_SECOND) throw new ApiError(429, 'rate-limited', '發言太快了');

    const row = await prisma.message.create({
      data: { roomId: ctx.roomId, senderId: ctx.userId, channel, recipientId, body, speakerNpcId, speakerName },
    });
    const message = toMessage(row);
    await notify(req, 'message.created', message);
    res.status(201).json(message);
  });

  // ---------- 編輯自己的訊息 ----------
  router.patch('/:messageId', async (req, res) => {
    const ctx = roomContext(res);
    const message = await findVisibleMessage(ctx, req.params.messageId);
    if (message.channel === 'clue' && !ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以修改線索');
    if (message.senderId !== ctx.userId) throw new ApiError(403, 'forbidden', '只能編輯自己的訊息');
    const body = checkText(
      req.body?.body,
      MAX_MESSAGE_LENGTH,
      `訊息不能超過 ${MAX_MESSAGE_LENGTH} 字`,
    );

    const row = await prisma.message.update({
      where: { id: message.id },
      data: { body, editedAt: new Date() },
    });
    const updated = toMessage(row);
    await notify(req, 'message.updated', updated);
    res.json(updated);
  });

  // ---------- 刪除（軟刪除）：自己的訊息；GM 另外可以刪主要頻道裡別人的訊息 ----------
  router.delete('/:messageId', async (req, res) => {
    const ctx = roomContext(res);
    const message = await findVisibleMessage(ctx, req.params.messageId);
    if (message.channel === 'clue' && !ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以刪除線索');
    if (!canDeleteMessage(ctx.rules, ctx.userId, message))
      throw new ApiError(403, 'forbidden', '不能刪除這則訊息');

    const row = await prisma.message.update({
      where: { id: message.id },
      data: { deletedAt: new Date(), body: '' },
    });
    const deleted = toMessage(row);
    await notify(req, 'message.deleted', deleted);
    res.json(deleted);
  });

  return router;
}

/**
 * 私訊分頁的對話列表：每一對人一個對話，附上最後一則訊息，最近的在上面。
 * 每個人（包括 GM）只看到自己參與的對話。
 */
export function whisperThreadsRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });

  router.get('/', async (_req, res) => {
    const ctx = roomContext(res);
    // 「每一對人的最後一則」要用 PostgreSQL 的 DISTINCT ON，Prisma 的查詢寫不出來，
    // 所以先用 $queryRaw 找出每段對話最後一則的 id（$queryRaw 的 ${} 會自動變成參數，不怕 SQL injection），
    // 再用 Prisma 讀那幾則訊息。
    // 參數是文字，欄位是 UUID，所以要加 ::uuid 轉型，不然 PostgreSQL 會說 uuid 和 text 不能比。
    const latest = await prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT ON (LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id)) id
      FROM messages
      WHERE room_id = ${ctx.roomId}::uuid AND channel = 'whisper' AND deleted_at IS NULL
        AND (sender_id = ${ctx.userId}::uuid OR recipient_id = ${ctx.userId}::uuid)
      ORDER BY LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id), created_at DESC, id DESC`;
    const rows = await prisma.message.findMany({
      where: { id: { in: latest.map((r) => r.id) } },
      orderBy: NEWEST_FIRST,
    });
    const threads: WhisperThread[] = rows.map((r) => ({
      participantIds: [r.senderId, r.recipientId!].sort() as [string, string],
      lastMessage: toMessage(r),
    }));
    res.json(threads);
  });

  return router;
}
