// ============================================================
// 第五組「遊戲互動」的 API 入口：訊息、私訊、擲骰、技能檢定、場景、個人筆記
// 全部掛在 /api/rooms/:roomCode 底下（網址用房號，例如 A7F3K9）。
//
// 掛上去的方式（server/src/index.ts，共用檔，等組員同意再加）：
//   import { db } from './db.js';
//   import { gameInteractionRouter } from './game-interaction/router.js';
//   app.use(express.json());
//   app.use('/api/rooms/:roomCode', gameInteractionRouter(db));
//   app.use(errorHandler); // ① 帳號組 errors.ts 的錯誤處理，要放在所有路由後面
// ============================================================
import { Router } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { requireMember } from './http.js';
import { secureRandom, type RandomSource } from './dice.js';
import { messagesRouter, whisperThreadsRouter } from './routes/messages.js';
import { diceRouter, skillChecksRouter } from './routes/dice.js';
import { sceneRouter } from './routes/scene.js';
import { notesRouter } from './routes/notes.js';

export function gameInteractionRouter(prisma: PrismaClient, random: RandomSource = secureRandom) {
  const room = Router({ mergeParams: true });
  // 每個 /api/rooms/:roomCode/... 都先用房號找到房間，再檢查「是不是這個房間的成員」
  room.use(requireMember(prisma));
  room.use('/messages', messagesRouter(prisma));
  room.use('/whisper-threads', whisperThreadsRouter(prisma));
  room.use('/dice-rolls', diceRouter(prisma, random));
  room.use('/skill-checks', skillChecksRouter(prisma, random));
  room.use('/scene', sceneRouter(prisma));
  room.use('/notes', notesRouter(prisma));
  return room;
}
