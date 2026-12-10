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
//   409 character-in-use：角色使用中（被選在等待中或遊戲中的房間），角色卡頁不能存檔、換肖像、刪除；
//                         遊戲房的數值修改走房間 API（room-api.ts），照常存（character-sheet「Character in use」）
// 還沒做：同房間 GM／成員看別人角色的權限（Field visibility，等房間大廳組）。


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

function toDetail(row: CharacterRow, inUseRoomCode: string | null): CharacterDetail {
  const character = toCharacter(row);
  const derived = deriveSheet(normalizeRuleData(row.ruleData), row.occupation);
  return { ...character, inUseRoomCode, derived };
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

/** 使用中的房間狀態（character-sheet「Character in use」）。 */
const IN_USE_ROOM_STATUSES = ['waiting', 'playing'];

/** 角色使用中時的房號；沒有就是 null。一個角色同時只會被選在一間房間。 */
async function findInUseRoomCode(client: Prisma.TransactionClient, characterId: string) {
  const member = await client.roomMember.findFirst({
    where: { characterId, room: { deletedAt: null, status: { in: IN_USE_ROOM_STATUSES } } },
    select: { room: { select: { roomCode: true } } },
  });
  return member?.room.roomCode ?? null;
}

/** 一次查多個角色的使用中房號（列表用）。 */
async function findInUseRoomCodes(characterIds: string[]) {
  const members = await db.roomMember.findMany({
    where: {
      characterId: { in: characterIds },
      room: { deletedAt: null, status: { in: IN_USE_ROOM_STATUSES } },
    },
    select: { characterId: true, room: { select: { roomCode: true } } },
  });
  return new Map(members.map((member) => [member.characterId, member.room.roomCode]));
}

/**
 * 從角色卡頁修改或刪除前呼叫：鎖住角色列再查是否使用中，使用中丟 409 character-in-use。
 * 選角（room-api.ts 的 findOwnedCharacter）也鎖同一列，檢查和修改之間不會被選進房間。
 */
async function lockUnlessInUse(tx: Prisma.TransactionClient, characterId: string, message: string) {
  await tx.$queryRaw`SELECT id FROM characters WHERE id = ${characterId}::uuid FOR UPDATE`;
  const roomCode = await findInUseRoomCode(tx, characterId);
  if (roomCode) throw new ApiError(409, 'character-in-use', `${message}（房號 ${roomCode}）`);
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
  const inUse = await findInUseRoomCodes(rows.map((row) => row.id));
  const items: CharacterListItem[] = rows.map((row) => ({
    ...row,
    updatedAt: row.updatedAt.toISOString(),
    inUseRoomCode: inUse.get(row.id) ?? null,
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
  res.status(201).json(toDetail(row, null));
});

characterRouter.get('/:id', async (req, res) => {
  const row = await findOwnCharacter(req);
  res.json(toDetail(row, await findInUseRoomCode(db, row.id)));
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
  const saved = await db.$transaction(async (tx) => {
    await lockUnlessInUse(tx, row.id, '這個角色正在房間中使用，無法編輯');
    const { count } = await tx.character.updateMany({
      where: { id: row.id, ownerId: row.ownerId, updatedAt: baseUpdatedAt, deletedAt: null },
      data: { ...toColumns(input), portraitUrl },
    });
    if (count === 0) throw new ApiError(409, 'conflict', '角色卡已在別處更新');
    return tx.character.findUniqueOrThrow({ where: { id: row.id } });
  });
  if (portraitUrl === null) await deletePortrait(row.portraitUrl);
  res.json(toDetail(saved, null));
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
  try {
    saved = await db.$transaction(async (tx) => {
      await lockUnlessInUse(tx, row.id, '這個角色正在房間中使用，無法更換肖像');
      const updated = await tx.character.updateMany({
        where: { id: row.id, ownerId: row.ownerId, updatedAt: row.updatedAt, deletedAt: null }, data: { portraitUrl },
      });
      if (!updated.count) throw new ApiError(409, 'conflict', '角色卡已在別處更新');
      return tx.character.findUniqueOrThrow({ where: { id: row.id } });
    });
  } catch (error) {
    // 資料庫沒存成功，剛寫的檔案就沒人用了
    await deletePortrait(portraitUrl);
    throw error;
  }
  await deletePortrait(row.portraitUrl);
  res.json(toDetail(saved, null));
});

characterRouter.delete('/:id', async (req, res) => {
  const row = await findOwnCharacter(req);
  await db.$transaction(async (tx) => {
    await lockUnlessInUse(tx, row.id, '這個角色正在房間中使用，無法刪除');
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
