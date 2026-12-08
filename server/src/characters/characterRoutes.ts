import {
  deriveSheet,
  normalizeRuleData,
  type Character,
  type CharacterApiError,
  type CharacterDetail,
  type CharacterListItem,
  type CharacterSummary,
} from '@takoyaki/shared';
import express, { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { db } from '../db.js';
import { getCurrentUserId, isUuid } from '../currentUser.js';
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

// 角色卡 API（character-card；2026-12-05 決定的介面，見「Takoyaki 資料表草案」）。
//
//   GET    /api/v1/characters              自己的角色列表（只回摘要，最後編輯的在前面）
//   POST   /api/v1/characters              按「確定新增」時建立，回傳整張卡（201）
//   GET    /api/v1/characters/:id          整張卡，含伺服器算好的衍生數值
//   PUT    /api/v1/characters/:id          存整張卡；帶上次讀到的 updatedAt，不一樣回 409
//   DELETE /api/v1/characters/:id          軟刪除（204）：只填 deletedAt，資料和肖像檔都留著
//   GET    /api/v1/characters/:id/summary  給房間用的唯讀摘要
//   PUT    /api/v1/characters/:id/portrait 上傳肖像（multipart，欄位 portrait），回傳整張卡（含新的 updatedAt）
//
// 錯誤：輸入不合規則 400 { field, message }；沒登入 401；找不到、已刪除或不是自己的 404（不讓人知道有這個角色）；
// 在別處被改過 409；肖像格式不對或超過 2 MB 400。
// 移除肖像：PUT /:id 送 portraitUrl: null。換新或移除肖像時，舊的肖像檔會一起刪掉；刪除角色是軟刪除，肖像檔留著。
// 還沒做：房間相關的權限與「使用中不能刪」（等房間大廳組）。

const SUMMARY_EXCERPT_LENGTH = 200;

// 檔案先放記憶體（最多 2 MB），檢查過格式才寫進硬碟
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

function toSummary(row: CharacterRow): CharacterSummary {
  const data = normalizeRuleData(row.ruleData);
  const sheet = deriveSheet(data, row.occupation);
  const text = data.identity.appearance.trim() || data.backstory.story.trim();
  return {
    id: row.id,
    name: row.name,
    occupation: row.occupation,
    portraitUrl: row.portraitUrl,
    hp: { current: data.status.hp, max: sheet.maximums.hp },
    san: { current: data.status.san, max: sheet.maximums.san },
    excerpt: [...text].slice(0, SUMMARY_EXCERPT_LENGTH).join(''),
  };
}

function toColumns(input: CharacterInput) {
  return {
    name: input.name,
    occupation: input.occupation,
    tags: input.tags,
    ruleData: input.ruleData as unknown as Prisma.InputJsonValue,
  };
}

function sendError(res: Response, status: number, message: string, field?: string) {
  const body: CharacterApiError = field ? { field, message } : { message };
  res.status(status).json(body);
}

/** 找出自己的角色；找不到或不是自己的就回錯誤並傳回 null。 */
async function findOwnCharacter(req: Request, res: Response): Promise<CharacterRow | null> {
  const userId = getCurrentUserId(req);
  if (!userId) {
    sendError(res, 401, '請先登入');
    return null;
  }
  const id = String(req.params.id);
  const row = isUuid(id) ? await db.character.findUnique({ where: { id } }) : null;
  if (!row || row.deletedAt) {
    sendError(res, 404, '找不到這個角色');
    return null;
  }
  if (row.ownerId !== userId) {
    // 別人的角色和不存在一樣回 404，不讓人知道有這個角色（後端共用規格 四-4）。
    // TODO(room-lobby)：同房間的 GM 可以看整張卡、其他成員只能看摘要（character-sheet「Field visibility」）
    sendError(res, 404, '找不到這個角色');
    return null;
  }
  return row;
}

export const characterRouter = Router();

// 整張卡比全站預設的 100 KB 大，這個路由自己用 1 MB 上限解析 JSON（後端共用規格 五-3）
characterRouter.use(express.json({ limit: '1mb' }));

characterRouter.get('/', async (req, res) => {
  const userId = getCurrentUserId(req);
  if (!userId) return sendError(res, 401, '請先登入');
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
  const userId = getCurrentUserId(req);
  if (!userId) return sendError(res, 401, '請先登入');
  const input = parseCharacterInput(req.body);
  // 肖像要用上傳 API，建立時一律沒有肖像
  const row = await db.character.create({
    data: { ...toColumns(input), ownerId: userId, ruleSystem: RULE_SYSTEM, portraitUrl: null },
  });
  res.status(201).json(toDetail(row));
});

characterRouter.get('/:id', async (req, res) => {
  const row = await findOwnCharacter(req, res);
  if (row) res.json(toDetail(row));
});

characterRouter.get('/:id/summary', async (req, res) => {
  const row = await findOwnCharacter(req, res);
  if (row) res.json(toSummary(row));
});

characterRouter.put('/:id', async (req, res) => {
  const row = await findOwnCharacter(req, res);
  if (!row) return;

  const body = req.body as Record<string, unknown> | undefined;
  const baseUpdatedAt = typeof body?.updatedAt === 'string' ? new Date(body.updatedAt) : null;
  if (!baseUpdatedAt || Number.isNaN(baseUpdatedAt.getTime())) {
    return sendError(res, 400, '缺少上次讀取的 updatedAt', 'updatedAt');
  }
  // 肖像只能用上傳 API 換；這裡只接受不變或移除（null）
  const portraitUrl = body?.portraitUrl === undefined ? row.portraitUrl : body.portraitUrl;
  if (portraitUrl !== null && portraitUrl !== row.portraitUrl) {
    return sendError(res, 400, '肖像請用上傳功能更換', 'portraitUrl');
  }
  const input = parseCharacterInput(body);

  // 只在 updatedAt 和資料庫一樣時才更新；不一樣代表別的分頁先存了
  const { count } = await db.character.updateMany({
    where: { id: row.id, ownerId: row.ownerId, updatedAt: baseUpdatedAt, deletedAt: null },
    data: { ...toColumns(input), portraitUrl },
  });
  if (count === 0) {
    const latest = await db.character.findUnique({ where: { id: row.id } });
    const conflict: CharacterApiError = {
      message: '角色卡已在別處更新',
      ...(latest ? { character: toDetail(latest) } : {}),
    };
    return res.status(409).json(conflict);
  }
  if (portraitUrl === null) await deletePortrait(row.portraitUrl);
  const saved = await db.character.findUniqueOrThrow({ where: { id: row.id } });
  res.json(toDetail(saved));
});

characterRouter.put('/:id/portrait', async (req, res) => {
  const row = await findOwnCharacter(req, res);
  if (!row) return;

  await new Promise<void>((resolve, reject) => {
    readPortraitUpload(req, res, (error: unknown) => (error ? reject(error) : resolve()));
  });
  if (!req.file) return sendError(res, 400, '請選擇肖像圖片', 'portrait');
  const extension = detectPortraitType(req.file.buffer);
  if (!extension) return sendError(res, 400, '肖像只接受 JPG、PNG、WebP', 'portrait');

  const portraitUrl = await savePortrait(req.file.buffer, extension);
  let saved: CharacterRow;
  try {
    saved = await db.character.update({ where: { id: row.id }, data: { portraitUrl } });
  } catch (error) {
    // 資料庫沒存成功，剛寫的檔案就沒人用了
    await deletePortrait(portraitUrl);
    throw error;
  }
  await deletePortrait(row.portraitUrl);
  res.json(toDetail(saved));
});

characterRouter.delete('/:id', async (req, res) => {
  const row = await findOwnCharacter(req, res);
  if (!row) return;
  // TODO(room-lobby)：角色正在等待中或遊戲中的房間使用時回 409「這個角色正在房間中使用，無法刪除」
  // 軟刪除：只填 deletedAt，之後所有查詢都當作不存在
  await db.character.update({ where: { id: row.id }, data: { deletedAt: new Date() } });
  res.status(204).end();
});

/** 把 CharacterInputError 和上傳錯誤轉成 400；其他錯誤交給 Express 預設處理（500）。 */
export function characterErrorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: (error: unknown) => void,
) {
  if (error instanceof CharacterInputError) {
    return sendError(res, 400, error.message, error.field);
  }
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 400, '肖像檔案不能超過 2 MB', 'portrait');
    }
    return sendError(res, 400, '請用 portrait 欄位上傳一張圖片', 'portrait');
  }
  next(error);
}
