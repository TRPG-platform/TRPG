// ============================================================
// 第五組「遊戲互動」的 API 入口：訊息、私訊、擲骰、技能檢定、場景、個人筆記
// 全部掛在 /api/v1/rooms/:roomCode 底下（網址用房號，例如 A7F3K9）。
//
// 掛上去的方式（server/src/index.ts，共用檔，等組員同意再加）：
//   import { db } from './db.js';
//   import { gameInteractionRouter } from './game-interaction/router.js';
//   app.use('/api/v1/rooms/:roomCode', gameInteractionRouter(db));
// 只加掛路由這一行（後端共用規格 五.2）：
//   express.json() 全站只有一個（五.3），errorHandler 由 index.ts 最後統一掛一個（四.1），這裡都不另外加。
// ============================================================
import { Router } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { requireMember } from './http.js';
import { secureRandom, type RandomSource } from './dice.js';
import { messagesRouter, whisperThreadsRouter } from './routes/messages.js';
import { diceRouter, skillChecksRouter } from './routes/dice.js';
import { roomAssetsRouter, roomSceneRouter } from './routes/scene.js';
import { notesRouter } from './routes/notes.js';
import { sessionLogRouter } from './routes/session-log.js';

export function gameInteractionRouter(prisma: PrismaClient, random: RandomSource = secureRandom) {
  const room = Router({ mergeParams: true });
  // 第五組的每個路徑都先用房號找到房間，再檢查「是不是這個房間的成員」。
  // 成員檢查只掛在自己的路徑上，不用 room.use(member)：
  // ④ 房間大廳也掛在 /api/v1/rooms（例如 /:roomCode/join、/recruiting），不能被這裡的檢查擋掉。
  const member = requireMember(prisma);
  room.use('/messages', member, messagesRouter(prisma));
  room.use('/whisper-threads', member, whisperThreadsRouter(prisma));
  room.use('/dice-rolls', member, diceRouter(prisma, random));
  room.use('/skill-checks', member, skillChecksRouter(prisma, random));
  room.use('/scene', member, roomSceneRouter(prisma));
  room.use('/assets', member, roomAssetsRouter(prisma));
  room.use('/notes', member, notesRouter(prisma));
  room.use('/session-log', member, sessionLogRouter(prisma));
  return room;
}
