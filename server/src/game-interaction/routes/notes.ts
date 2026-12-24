// ============================================================
// 個人筆記 API：每人在每個房間一份，只有本人讀得到、改得到（GM 也看不到）
//
//   GET /api/v1/rooms/:roomCode/notes/me
//   PUT /api/v1/rooms/:roomCode/notes/me    { content }
//
// 路徑用 /me：前端不用（也不能）指定「誰的筆記」，一律是目前登入的人，
// 所以不可能讀到別人的筆記。
// ============================================================
import { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { ApiError } from '../../errors.js'; // ① 帳號組的錯誤格式
import { roomContext } from '../http.js';
import type { Note } from '../types.js';

const MAX_NOTE_LENGTH = 5000;

export function notesRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });

  // 讀自己的筆記；還沒寫過就回空白
  router.get('/me', async (_req, res) => {
    const ctx = roomContext(res);
    const row = await prisma.note.findUnique({
      where: { roomId_ownerId: { roomId: ctx.roomId, ownerId: ctx.userId } },
    });
    const note: Note = row
      ? { content: row.content, updatedAt: row.updatedAt.toISOString() }
      : { content: '', updatedAt: null };
    res.json(note);
  });

  // 存自己的筆記（整份覆蓋；空字串 = 清空）
  router.put('/me', async (req, res) => {
    const ctx = roomContext(res);
    const content = req.body?.content;
    if (typeof content !== 'string') throw new ApiError(400, 'validation', 'content 要是文字');
    if (content.length > MAX_NOTE_LENGTH) {
      throw new ApiError(400, 'validation', `筆記不能超過 ${MAX_NOTE_LENGTH} 字`);
    }

    // 沒有就新增、有就更新（upsert）
    const row = await prisma.note.upsert({
      where: { roomId_ownerId: { roomId: ctx.roomId, ownerId: ctx.userId } },
      create: { roomId: ctx.roomId, ownerId: ctx.userId, content },
      update: { content }, // updatedAt 由 Prisma 自動更新（schema 的 @updatedAt）
    });
    res.json({ content: row.content, updatedAt: row.updatedAt.toISOString() } satisfies Note);
  });

  return router;
}
