// ============================================================
// 訊息 API：主要頻道、場外、私訊
//
//   GET    /api/v1/rooms/:roomCode/messages?channel=main|ooc&before=<id>&limit=50
//   GET    /api/v1/rooms/:roomCode/messages?channel=whisper&participants=<a>,<b>&before=<id>&limit=50
//   GET    /api/v1/rooms/:roomCode/messages/speakers     GM 可使用的劇本 NPC
//   POST   /api/v1/rooms/:roomCode/messages              { channel, body, recipientId? }
//          附圖片時改用 multipart/form-data：同樣的欄位 + file（一張 JPG／PNG／WebP／GIF，≤5 MB），有圖時 body 可以空白
//   GET    /api/v1/rooms/:roomCode/messages/:messageId/image   附圖（只有看得到這則訊息的人讀得到）
//   GET    /api/v1/rooms/:roomCode/messages/:messageId/speaker-image   發言的 NPC 的圖片（權限和附圖一樣；#213）
//   PATCH  /api/v1/rooms/:roomCode/messages/:messageId   { body, removeImage? }（removeImage: true = 只移除附圖）
//   DELETE /api/v1/rooms/:roomCode/messages/:messageId
//   GET    /api/v1/rooms/:roomCode/whisper-threads       私訊分頁的對話列表（依對象分開）
//
// id 都是 UUID，沒有先後順序，所以「新到舊」用 createdAt 排，時間一樣再用 id 決定順序。
// ============================================================
import { Router, type Request } from 'express';
import type { Server } from 'socket.io';
import multer from 'multer';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PrismaClient, Message as MessageRow, Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../../errors.js'; // ① 帳號組的錯誤格式
import { checkText, isUuid, roomContext, type RoomContext } from '../http.js';
import { canDeleteMessage, canSeeMessage, canWhisper } from '../permissions.js';
import { isRoomMember } from '../other-groups.js'; // 房間成員是 ④ 房間大廳的資料
import type { Message, WhisperThread } from '../types.js';
import { versionedImageUrl } from '../../scripts/script-image-url.js';
import { readImagePosition } from '../../scripts/script-validation.js';
import { scriptImageType } from '../../scripts/script-image-api.js';
import { UPLOADS_DIR } from '../../uploads.js';
import { publishMessage } from '../../realtime/socket.js';
import { forgetSpeech, rememberSpeaker } from '../scene-speakers.js';
import { locate } from '../scene-state.js';

const MAX_MESSAGE_LENGTH = 1000;
const MESSAGES_PER_SECOND = 3;
const PAGE_SIZE = 50;
/** 聊天附圖的存放位置；和場景素材一樣放在 server/uploads 底下，不進 git */
const IMAGE_STORAGE = join(UPLOADS_DIR, '.chat-images');
const IMAGE_MEDIA = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' } as const;
const IMAGE_RULE = '只接受 JPG、PNG、WebP、GIF，且不能超過 5 MB';
const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 4 },
}).single('file');
/** 劇本圖片的網址；只接受這個格式，不能用 ../ 讀到別的檔案 */
const SCRIPT_IMAGE = /^\/api\/v1\/scripts\/images\/([0-9a-f-]{36}\.(?:png|jpg|webp))$/;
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
    hasImage: r.imageId !== null && r.deletedAt === null,
    createdAt: r.createdAt.toISOString(),
    editedAt: r.editedAt ? r.editedAt.toISOString() : null,
    deleted: r.deletedAt !== null,
  };
}

/** 看檔案內容判斷圖片格式（不信任副檔名）：JPG／PNG／WebP 沿用劇本圖片的判斷，聊天另外多收 GIF */
function chatImageType(bytes: Buffer): keyof typeof IMAGE_MEDIA | null {
  const type = scriptImageType(bytes);
  if (type) return type;
  const header = bytes.toString('ascii', 0, 6);
  return bytes.length >= 14 && (header === 'GIF87a' || header === 'GIF89a') ? 'gif' : null;
}

/** 訊息文字：一般要有內容；有附圖時可以空白 */
function checkBody(value: unknown, hasImage: boolean): string {
  if (hasImage && (value === undefined || (typeof value === 'string' && value.trim() === ''))) return '';
  return checkText(value, MAX_MESSAGE_LENGTH, `訊息不能超過 ${MAX_MESSAGE_LENGTH} 字`);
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
      const { id, name, imageUrl, imagePosition } = npc;
      if (typeof id !== 'string' || !id || id.length > 200 ||
          typeof name !== 'string' || !name.trim() || name.length > 200) return [];
      return [{
        id, name: name.trim(), imageUrl: typeof imageUrl === 'string' ? versionedImageUrl(imageUrl) : null,
        imagePosition: readImagePosition(imagePosition),
      }];
    });
  }

  /** NPC 的發言加上圖片的顯示位置；沒有 NPC 發言就不用查劇本 */
  async function withImagePositions(roomId: string, messages: Message[]): Promise<Message[]> {
    if (!messages.some((message) => message.speakerNpcId)) return messages;
    const positions = new Map((await listNpcSpeakers(roomId)).map((npc) => [npc.id, npc.imagePosition]));
    return messages.map((message) => {
      const position = message.speakerNpcId ? positions.get(message.speakerNpcId) : null;
      return position ? { ...message, speakerImagePosition: position } : message;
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
    res.json(await withImagePositions(ctx.roomId, rows.reverse().map(toMessage)));
  });

  // ---------- 讀附圖：跟讀訊息一樣的權限（私訊的圖只有對話雙方拿得到） ----------
  router.get('/:messageId/image', async (req, res) => {
    const ctx = roomContext(res);
    const message = await findVisibleMessage(ctx, req.params.messageId).catch(() => null);
    const row = message?.hasImage
      ? await prisma.message.findUnique({ where: { id: message.id }, select: { imageId: true, imageMimeType: true } })
      : null;
    if (!row?.imageId || !row.imageMimeType) throw new ApiError(404, 'not-found', '找不到這張圖片');
    const bytes = await readFile(join(IMAGE_STORAGE, row.imageId)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') throw new ApiError(404, 'not-found', '找不到這張圖片');
      throw error;
    });
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.type(row.imageMimeType).send(bytes);
  });

  // ---------- 讀發言 NPC 的圖片：劇本圖片平常只有上傳的 GM 讀得到，這裡只開放已經發言過的 NPC ----------
  router.get('/:messageId/speaker-image', async (req, res) => {
    const ctx = roomContext(res);
    const notFound = () => new ApiError(404, 'not-found', '找不到這張圖片');
    const message = await findVisibleMessage(ctx, req.params.messageId).catch(() => null);
    const imageUrl = message?.speakerNpcId
      ? (await listNpcSpeakers(ctx.roomId)).find((npc) => npc.id === message.speakerNpcId)?.imageUrl
      : null;
    if (!imageUrl) throw notFound();
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    if (/^https?:\/\//i.test(imageUrl)) {
      res.redirect(imageUrl);
      return;
    }
    const filename = SCRIPT_IMAGE.exec(imageUrl)?.[1];
    if (!filename) throw notFound();
    // 劇本圖片依上傳者分資料夾；房間的劇本一定是 GM 的
    const owner = createHash('sha256').update(ctx.rules.gmId).digest('hex');
    const bytes = await readFile(join(UPLOADS_DIR, 'script-images', owner, filename)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') throw notFound();
      throw error;
    });
    res.type(filename).send(bytes);
  });

  // ---------- 送出訊息（可以附一張圖） ----------
  router.post('/', (req, res, next) => {
    // 不是 multipart（只有文字）時 multer 會直接跳過
    uploadImage(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError) next(new ApiError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'validation', IMAGE_RULE));
      else next(error);
    });
  }, async (req, res) => {
    const ctx = roomContext(res);
    const file = req.file;
    const imageType = file ? chatImageType(file.buffer) : null;
    if (file && !imageType) throw new ApiError(415, 'unsupported-image', IMAGE_RULE);
    const channel = req.body?.channel;
    if (!CHANNELS.includes(channel))
      throw new ApiError(400, 'validation', 'channel 要是 main、ooc、clue 或 whisper');
    if (channel === 'clue' && !ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以發布線索');
    let speakerNpcId: string | null = null;
    let speakerName: string | null = null;
    let speakerImagePosition: Message['speakerImagePosition'];
    if (req.body?.speakerNpcId !== undefined && req.body?.speakerNpcId !== null) {
      if (!ctx.isGm || channel !== 'main') throw new ApiError(403, 'forbidden', '只有 GM 可以在主要頻道使用 NPC 發言');
      const requestedId = req.body.speakerNpcId;
      if (typeof requestedId !== 'string' || !requestedId || requestedId.length > 200) throw new ApiError(400, 'validation', 'NPC 不存在');
      const npc = (await listNpcSpeakers(ctx.roomId)).find((entry) => entry.id === requestedId);
      if (!npc) throw new ApiError(400, 'validation', 'NPC 不存在或名稱無效');
      speakerNpcId = requestedId;
      speakerName = npc.name;
      speakerImagePosition = npc.imagePosition ?? undefined;
    }
    const body = checkBody(req.body?.body, Boolean(file));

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

    // 先存檔再寫資料庫；寫資料庫失敗就把檔案刪掉，不留沒有訊息的圖
    const imageId = file && imageType ? randomUUID() : null;
    const imagePath = imageId ? join(IMAGE_STORAGE, imageId) : null;
    if (file && imagePath) {
      await mkdir(IMAGE_STORAGE, { recursive: true });
      await writeFile(imagePath, file.buffer, { flag: 'wx' });
    }
    let row: MessageRow;
    try {
      row = await prisma.message.create({
        data: {
          roomId: ctx.roomId, senderId: ctx.userId, channel, recipientId, body, speakerNpcId, speakerName,
          imageId, imageMimeType: imageType ? IMAGE_MEDIA[imageType] : null,
        },
      });
    } catch (error) {
      if (imagePath) await unlink(imagePath).catch(() => undefined);
      throw error;
    }
    const message: Message = { ...toMessage(row), ...(speakerImagePosition ? { speakerImagePosition } : {}) };
    // 記下場景的發言者，晚進房間的人才看得到立繪；GM 用自己的身分發言沒有立繪
    if (channel === 'main' && (speakerNpcId || !ctx.isGm)) {
      await locate(prisma, ctx.roomId, ctx.userId)
        .then((place) => rememberSpeaker(place.backgroundAssetId, message))
        .catch(() => console.error('場景發言者未能記錄，訊息已儲存'));
    }
    await notify(req, 'message.created', message);
    res.status(201).json(message);
  });

  // ---------- 編輯自己的訊息 ----------
  router.patch('/:messageId', async (req, res) => {
    const ctx = roomContext(res);
    const message = await findVisibleMessage(ctx, req.params.messageId);
    if (message.channel === 'clue' && !ctx.isGm) throw new ApiError(403, 'forbidden', '只有 GM 可以修改線索');
    if (message.senderId !== ctx.userId) throw new ApiError(403, 'forbidden', '只能編輯自己的訊息');
    // 附圖訊息可以把文字改成空白（只留圖）；可以移除附圖，但不能換圖
    const removeImage = req.body?.removeImage === true && message.hasImage;
    const body = checkBody(req.body?.body, message.hasImage && !removeImage);

    const before = removeImage
      ? await prisma.message.findUnique({ where: { id: message.id }, select: { imageId: true } })
      : null;
    const row = await prisma.message.update({
      where: { id: message.id },
      data: { body, editedAt: new Date(), ...(removeImage ? { imageId: null, imageMimeType: null } : {}) },
    });
    if (before?.imageId) await unlink(join(IMAGE_STORAGE, before.imageId)).catch(() => undefined);
    const [updated] = await withImagePositions(ctx.roomId, [toMessage(row)]);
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
    // 軟刪除保留資料列，但附圖檔案直接刪掉（刪除後本來就讀不到）
    if (row.imageId) await unlink(join(IMAGE_STORAGE, row.imageId)).catch(() => undefined);
    forgetSpeech(ctx.roomId, message.id);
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
