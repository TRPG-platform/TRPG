import {
  deriveSheet,
  normalizeRuleData,
  type Character,
  type CharacterDetail,
  type CharacterListItem,
} from '@takoyaki/shared';
import express, { Router, type ErrorRequestHandler, type Request } from 'express';
import multer from 'multer';
import { db } from '../db.js';
import { getCurrentUserId, isUuid } from '../currentUser.js';
import { ApiError } from '../errors.js';
import type { Character as CharacterRow, Prisma } from '../generated/prisma/client.js';
import {
  CharacterInputError,
  RULE_SYSTEM,
  parseCharacterInput,
  type CharacterInput,
} from './characterInput.js';
import {
  MAX_PORTRAIT_BYTES,
  deletePortrait,
  detectPortraitType,
  savePortrait,
} from './portraitStorage.js';
import { toCharacterSummary } from './characterSummary.js';
import type { Server as SocketServer } from 'socket.io';
import { publishRoomChange } from '../realtime/socket.js';

// 角色卡 API（character-card；2026-12-05 決定的介面，見「Takoyaki 資料表草案」）。
//
//   GET    /api/v1/characters              自己的角色列表（只回摘要，最後編輯的在前面）
//   POST   /api/v1/characters              按「確定新增」時建立，回傳整張卡（201）
//   GET    /api/v1/characters/:id          整張卡，含伺服器算好的衍生數值
//   PUT    /api/v1/characters/:id          存整張卡；帶上次讀到的 updatedAt，不一樣回 409（不附資料，前端自己重讀）
//   DELETE /api/v1/characters/:id          軟刪除（204）：只填 deletedAt，資料和肖像檔都留著
//   GET    /api/v1/characters/:id/summary  給房間用的唯讀摘要
//   PUT    /api/v1/characters/:id/portrait 上傳肖像（multipart，欄位 portrait），回傳整張卡（含新的 updatedAt）
//
// 錯誤一律丟 ApiError，由全站的 errorHandler 回 { error: { code, message, fields? } }（後端共用規格 四）：
//   400 validation：輸入不合規則、肖像格式不對或超過 3 MB；fields 寫是哪個欄位
//   401 unauthorized：沒登入
//   404 not-found：找不到、已刪除或不是自己的（不讓人知道有這個角色）
//   409 conflict：在別處被改過
//   413 payload-too-large：整張卡超過 1 MB
// 移除肖像：PUT /:id 送 portraitUrl: null。換新或移除肖像時，舊的肖像檔會一起刪掉；刪除角色是軟刪除，肖像檔留著。
// 還沒做：房間相關的權限與「使用中不能刪」（等房間大廳組）。


// 檔案先放記憶體（最多 3 MB），檢查過格式才寫進硬碟
const readPortraitUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PORTRAIT_BYTES, files: 1 },
}).single('portrait');

function toCharacter(row: CharacterRow): Character {
  return {
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    occupation: row.occupation,
    portraitUrl: row.portraitUrl,
    ruleSystem: row.ruleSystem,
    // 讀出來時補回 version 等預設欄位
    ruleData: normalizeRuleData(row.ruleData) as unknown as Record<string, unknown>,
    tags: row.tags,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDetail(row: CharacterRow): CharacterDetail {
  const character = toCharacter(row);
  const derived = deriveSheet(normalizeRuleData(row.ruleData), row.occupation);
  return { ...character, derived };
}

function toColumns(input: CharacterInput) {
  return {
    name: input.name,
    occupation: input.occupation,
    tags: input.tags,
    ruleData: input.ruleData as unknown as Prisma.InputJsonValue,
  };
}

/** 某個欄位填錯：400 validation，fields 寫是哪個欄位。 */
function fieldError(field: string, message: string) {
  return new ApiError(400, 'validation', message, { [field]: message });
}

const notFoundError = () => new ApiError(404, 'not-found', '找不到這個角色');

/** 先按順序鎖房間再更新角色，與房間內更新的鎖定順序一致。 */
async function lockCharacterRooms(tx: Prisma.TransactionClient, characterId: string, ownerId: string) {
  return tx.$queryRaw<{ id: string; roomCode: string }[]>`
    SELECT r.id, r.room_code AS "roomCode"
    FROM rooms r JOIN room_members m ON m.room_id = r.id
    WHERE m.character_id = ${characterId}::uuid AND m.user_id = ${ownerId}::uuid
      AND r.deleted_at IS NULL AND r.status IN ('waiting', 'playing')
    ORDER BY r.id FOR UPDATE OF r`;
}

async function notifyCharacterRooms(req: Request, rooms: { roomCode: string }[]) {
  const io = req.app.locals.realtime as SocketServer | undefined;
  if (!io) return;
  for (const room of rooms) {
    try { await publishRoomChange(io, db, room.roomCode); }
    catch { console.error('角色已儲存，但房間通知未能送出'); }
  }
}

/** 目前使用者；沒登入丟 401。 */
function requireUserId(req: Request): string {
  const userId = getCurrentUserId(req);
  if (!userId) throw new ApiError(401, 'unauthorized', '請先登入');
  return userId;
}

/** 找出自己的角色；找不到、已刪除或不是自己的丟 404。 */
async function findOwnCharacter(req: Request): Promise<CharacterRow> {
  const userId = requireUserId(req);
  const id = String(req.params.id);
  const row = isUuid(id) ? await db.character.findUnique({ where: { id } }) : null;
  if (!row || row.deletedAt) throw notFoundError();
  if (row.ownerId !== userId) {
    // 別人的角色和不存在一樣回 404，不讓人知道有這個角色（後端共用規格 四-4）。
    // TODO(room-lobby)：同房間的 GM 可以看整張卡、其他成員只能看摘要（character-sheet「Field visibility」）
    throw notFoundError();
  }
  return row;
}

export const characterRouter = Router();

// 整張卡比全站預設的 100 KB 大，這個路由自己用 1 MB 上限解析 JSON（後端共用規格 五-3）
characterRouter.use(express.json({ limit: '1mb' }));

characterRouter.get('/', async (req, res) => {
  const userId = requireUserId(req);
  const rows = await db.character.findMany({
    where: { ownerId: userId, deletedAt: null },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      occupation: true,
      portraitUrl: true,
      tags: true,
      updatedAt: true,
    },
  });
  const items: CharacterListItem[] = rows.map((row) => ({
    ...row,
    updatedAt: row.updatedAt.toISOString(),
  }));
  res.json(items);
});

characterRouter.post('/', async (req, res) => {
  const userId = requireUserId(req);
  const input = parseCharacterInput(req.body);
  // 肖像要用上傳 API，建立時一律沒有肖像
  const row = await db.character.create({
    data: { ...toColumns(input), ownerId: userId, ruleSystem: RULE_SYSTEM, portraitUrl: null },
  });
  res.status(201).json(toDetail(row));
});

characterRouter.get('/:id', async (req, res) => {
  const row = await findOwnCharacter(req);
  res.json(toDetail(row));
});

characterRouter.get('/:id/summary', async (req, res) => {
  const row = await findOwnCharacter(req);
  res.json(toCharacterSummary(row));
});

characterRouter.put('/:id', async (req, res) => {
  const row = await findOwnCharacter(req);

  const body = req.body as Record<string, unknown> | undefined;
  const baseUpdatedAt = typeof body?.updatedAt === 'string' ? new Date(body.updatedAt) : null;
  if (!baseUpdatedAt || Number.isNaN(baseUpdatedAt.getTime())) {
    throw fieldError('updatedAt', '缺少上次讀取的 updatedAt');
  }
  // 肖像只能用上傳 API 換；這裡只接受不變或移除（null）
  const portraitUrl = body?.portraitUrl === undefined ? row.portraitUrl : body.portraitUrl;
  if (portraitUrl !== null && portraitUrl !== row.portraitUrl) {
    throw fieldError('portraitUrl', '肖像請用上傳功能更換');
  }
  const input = parseCharacterInput(body);

  // 只在 updatedAt 和資料庫一樣時才更新；不一樣代表別的分頁先存了
  const { saved, rooms } = await db.$transaction(async (tx) => {
    const rooms = await lockCharacterRooms(tx, row.id, row.ownerId);
    const { count } = await tx.character.updateMany({
      where: { id: row.id, ownerId: row.ownerId, updatedAt: baseUpdatedAt, deletedAt: null },
      data: { ...toColumns(input), portraitUrl },
    });
    if (count === 0) throw new ApiError(409, 'conflict', '角色卡已在別處更新');
    for (const room of rooms) await tx.room.update({ where: { id: room.id }, data: { version: { increment: 1 } } });
    const saved = await tx.character.findUniqueOrThrow({ where: { id: row.id } });
    return { saved, rooms };
  });
  if (portraitUrl === null) await deletePortrait(row.portraitUrl);
  await notifyCharacterRooms(req, rooms);
  res.json(toDetail(saved));
});

characterRouter.put('/:id/portrait', async (req, res) => {
  const row = await findOwnCharacter(req);

  await new Promise<void>((resolve, reject) => {
    readPortraitUpload(req, res, (error: unknown) => (error ? reject(error) : resolve()));
  });
  if (!req.file) throw fieldError('portrait', '請選擇肖像圖片');
  const extension = detectPortraitType(req.file.buffer);
  if (!extension) throw fieldError('portrait', '肖像只接受 JPG、PNG、WebP');

  const portraitUrl = await savePortrait(req.file.buffer, extension);
  let saved: CharacterRow;
  let rooms: { roomCode: string }[];
  try {
    ({ saved, rooms } = await db.$transaction(async (tx) => {
      const rooms = await lockCharacterRooms(tx, row.id, row.ownerId);
      const updated = await tx.character.updateMany({
        where: { id: row.id, ownerId: row.ownerId, updatedAt: row.updatedAt, deletedAt: null }, data: { portraitUrl },
      });
      if (!updated.count) throw new ApiError(409, 'conflict', '角色卡已在別處更新');
      for (const room of rooms) await tx.room.update({ where: { id: room.id }, data: { version: { increment: 1 } } });
      const saved = await tx.character.findUniqueOrThrow({ where: { id: row.id } });
      return { saved, rooms };
    }));
  } catch (error) {
    // 資料庫沒存成功，剛寫的檔案就沒人用了
    await deletePortrait(portraitUrl);
    throw error;
  }
  await deletePortrait(row.portraitUrl);
  await notifyCharacterRooms(req, rooms);
  res.json(toDetail(saved));
});

characterRouter.delete('/:id', async (req, res) => {
  const row = await findOwnCharacter(req);
  await db.$transaction(async (tx) => {
    // 選角同樣鎖住角色列，確保檢查和刪除之間不會被選入房間。
    await tx.$queryRaw`SELECT id FROM characters WHERE id = ${row.id}::uuid FOR UPDATE`;
    const selected = await tx.roomMember.findFirst({ where: {
      characterId: row.id, room: { deletedAt: null, status: { in: ['waiting', 'playing'] } },
    }, select: { roomId: true } });
    if (selected) throw new ApiError(409, 'conflict', '這個角色正在房間中使用，無法刪除');
    const deleted = await tx.character.updateMany({ where: { id: row.id, ownerId: row.ownerId, deletedAt: null }, data: { deletedAt: new Date() } });
    if (deleted.count === 0) throw notFoundError();
  });
  res.status(204).end();
});

/**
 * 把角色卡自己的錯誤轉成 ApiError，再交給全站的 errorHandler 回傳。
 * 輸入不合規則、上傳錯誤 → 400；整張卡超過 1 MB → 413。
 */
export const characterErrorHandler: ErrorRequestHandler = (error, _req, _res, next) => {
  if (error instanceof CharacterInputError) {
    return next(fieldError(error.field, error.message));
  }
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return next(fieldError('portrait', '肖像檔案不能超過 3 MB'));
    }
    return next(fieldError('portrait', '請用 portrait 欄位上傳一張圖片'));
  }
  // TODO(#128)：共用的 errorHandler 還不認得 express.json() 的「資料太大」錯誤，會回 500；
  // 帳號組在 errorHandler 補上後，這段就拿掉
  if (error?.type === 'entity.too.large') {
    return next(new ApiError(413, 'payload-too-large', '角色卡資料太大（上限 1 MB）'));
  }
  next(error);
};
