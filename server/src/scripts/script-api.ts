import { scriptTransferRouter } from './script-transfer.js';
import { ApiError } from '../errors.js';
import { scriptSummary, scriptDetail } from './script-serializer.js';
import type { ScriptApiList, ScriptApiFavorites } from '@takoyaki/shared';
import { validateScriptFields } from './script-fields.js';
import { Router } from 'express';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { validateScriptContent, resolveScriptStatus } from './script-validation.js';


const emptyContent = { chapters: [], scenes: [], npcs: [] };
const textFields = ['title', 'ruleSystem', 'category', 'synopsis'] as const;
const numberFields = ['playerMin', 'playerMax', 'estimatedHoursMin', 'estimatedHoursMax'] as const;
const fieldLabels: Record<(typeof textFields)[number] | (typeof numberFields)[number], string> = {
  title: '劇本標題', ruleSystem: '規則系統', category: '劇本類型', synopsis: '劇本簡介',
  playerMin: '最少人數', playerMax: '最多人數', estimatedHoursMin: '最短時數', estimatedHoursMax: '最長時數',
};

function bodyData(body: unknown, create: boolean) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'validation', '劇本資料格式不正確。');
  const input = body as Record<string, unknown>;
  const allowed = new Set<string>([...textFields, ...numberFields, 'tags', 'coverUrl', 'content', 'publish']);
  if (Object.keys(input).some((key) => !allowed.has(key))) throw new ApiError(400, 'validation', '劇本資料含有不能修改的欄位。');
  const data: Prisma.ScriptUpdateInput = {};
  for (const key of textFields) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== 'string') throw new ApiError(400, 'validation', `${fieldLabels[key]}須為文字。`);
    data[key] = input[key];
  }
  for (const key of numberFields) {
    const value = input[key];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 1)) {
      throw new ApiError(400, 'validation', `${fieldLabels[key]}須為正整數或留空。`);
    }
    data[key] = value as number | null;
  }
  if (input.tags !== undefined) {
    if (!Array.isArray(input.tags) || input.tags.some((tag: unknown) => typeof tag !== 'string' || !tag.trim())) {
      throw new ApiError(400, 'validation', '標籤不能是空白。');
    }
    data.tags = input.tags as string[];
  }
  if (input.coverUrl !== undefined) {
    if (input.coverUrl !== null && typeof input.coverUrl !== 'string') throw new ApiError(400, 'validation', '封面圖片網址格式不正確。');
    data.coverUrl = input.coverUrl as string | null;
  }
  if (create || input.content !== undefined) {
    try { validateScriptContent(input.content === undefined && create ? emptyContent : input.content); }
    catch (error) { throw new ApiError(400, 'validation', error instanceof Error ? error.message : '劇本內容格式不正確。'); }
    data.content = (input.content ?? emptyContent) as Prisma.InputJsonValue;
  }
  if (input.publish !== undefined && typeof input.publish !== 'boolean') throw new ApiError(400, 'validation', '發布設定格式不正確。');
  return { input, data };
}

const defaults = { title: '', synopsis: '', ruleSystem: 'CoC 7e', category: '', tags: [],
  playerMin: null, playerMax: null, estimatedHoursMin: null, estimatedHoursMax: null };
function validateFields(value: Record<string, unknown>, requireComplete: boolean) {
  try { validateScriptFields(value, requireComplete); }
  catch (reason) { throw new ApiError(400, 'validation', reason instanceof Error ? reason.message : '劇本資料格式不正確。'); }
}


export function scriptRouter(prisma: PrismaClient, ownerId: string) {
  const router = Router();
  router.use('/transfer', scriptTransferRouter(prisma, ownerId));
  router.param('id', (req, _res, next, value: string) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
      next(new ApiError(404, 'not-found', '找不到這個劇本。')); return;
    }
    req.params.id = value.toLowerCase();
    next();
  });
  router.get('/favorites', async (_req, res) => {
    const items = await prisma.scriptFavorite.findMany({
      where: { userId: ownerId, script: { ownerId, deletedAt: null } }, select: { scriptId: true },
    });
    res.json({ ids: items.map(item => item.scriptId) } satisfies ScriptApiFavorites);
  });
  router.put('/:id/favorite', async (req, res) => {
    const scriptId = String(req.params.id);
    await prisma.$transaction(async tx => {
      const script = await tx.script.findUnique({ where: { id: scriptId, ownerId, deletedAt: null } });
      if (!script) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      if (script.ownerId !== ownerId) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      await tx.scriptFavorite.upsert({ where: { userId_scriptId: { userId: ownerId, scriptId } },
        create: { userId: ownerId, scriptId }, update: {} });
    });
    res.status(204).end();
  });
  router.delete('/:id/favorite', async (req, res) => {
    const scriptId = String(req.params.id);
    await prisma.$transaction(async tx => {
      const script = await tx.script.findUnique({ where: { id: scriptId, ownerId, deletedAt: null } });
      if (!script) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      if (script.ownerId !== ownerId) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      await tx.scriptFavorite.deleteMany({ where: { userId: ownerId, scriptId } });
    });
    res.status(204).end();
  });
  router.get('/', async (req, res) => {
    const query = req.query;
    if (Object.keys(query).some(key => /^(page|pageSize)\[/.test(key))) {
      throw new ApiError(400, 'validation', '分頁參數格式不正確。');
    }
    const scalar = (key: string) => {
      const value = query[key];
      if (value !== undefined && typeof value !== 'string') throw new ApiError(400, 'validation', '查詢條件格式不正確。');
      return value as string | undefined;
    };
    const pageText = scalar('page') ?? '1';
    if (!/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(Number(pageText))) throw new ApiError(400, 'validation', '頁碼須為正整數。');
    const page = Number(pageText);
    if (page > 1000000) throw new ApiError(400, 'validation', '頁碼過大。');
    const pageSizeText = scalar('pageSize') ?? '4';
    if (!/^[1-9]\d*$/.test(pageSizeText) || !Number.isSafeInteger(Number(pageSizeText))) {
      throw new ApiError(400, 'validation', '每頁筆數須為正整數。');
    }
    const pageSize = Number(pageSizeText);
    if (pageSize > 100) throw new ApiError(400, 'validation', '每頁最多 100 筆。');
    const sort = scalar('sort') ?? 'updatedAt';
    if (sort !== 'updatedAt' && sort !== 'createdAt') throw new ApiError(400, 'validation', '排序方式不正確。');
    const status = scalar('status');
    if (status && !['draft', 'published', 'in-progress', 'completed'].includes(status)) throw new ApiError(400, 'validation', '劇本狀態不正確。');
    const tags = query.tags === undefined ? [] : typeof query.tags === 'string' ? [query.tags] : query.tags;
    if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || !tag.trim())) throw new ApiError(400, 'validation', '標籤不能是空白。');
    const q = scalar('q')?.trim();
    const where: Prisma.ScriptWhereInput = {
      ownerId, deletedAt: null,
      ...(status ? { status: (status === 'in-progress' ? 'in_progress' : status) as 'draft' | 'published' | 'in_progress' | 'completed' } : {}),
      ...(scalar('ruleSystem') ? { ruleSystem: scalar('ruleSystem') } : {}),
      ...(tags.length ? { tags: { hasEvery: tags as string[] } } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { ruleSystem: { contains: q, mode: 'insensitive' } }, { tags: { has: q } }] } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.script.findMany({ where, orderBy: [{ [sort]: 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
      prisma.script.count({ where }),
    ]);
    res.json({ items: items.map(scriptSummary), page, pageSize, total } satisfies ScriptApiList);
  });
  router.get('/:id', async (req, res) => {
    const item = await prisma.script.findUnique({ where: { id: String(req.params.id), ownerId, deletedAt: null } });
    if (!item) throw new ApiError(404, 'not-found', '找不到這個劇本。');
    if (item.ownerId !== ownerId) throw new ApiError(404, 'not-found', '找不到這個劇本。');
    res.json(scriptDetail(item));
  });
  router.post('/', async (req, res) => {
    const { input, data } = bodyData(req.body, true);
    const create = { ...data, ownerId, status: resolveScriptStatus(undefined, input.publish) } as Prisma.ScriptCreateInput;
    validateFields({ ...defaults, ...input }, input.publish === true);
    const item = await prisma.script.create({ data: create });
    res.status(201).location(`/api/v1/scripts/${item.id}`).json(scriptDetail(item));
  });
  router.patch('/:id', async (req, res) => {
    const { input, data } = bodyData(req.body, false);
    const item = await prisma.$transaction(async (tx) => {
      const current = await tx.script.findUnique({ where: { id: String(req.params.id), ownerId, deletedAt: null } });
      if (!current) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      if (current.ownerId !== ownerId) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      validateFields({ ...defaults, ...current, ...input }, input.publish === true || current.status !== 'draft');
      const status = resolveScriptStatus(current.status === 'in_progress' ? 'in-progress' : current.status, input.publish);
      return tx.script.update({ where: { id: current.id, ownerId, deletedAt: null }, data: { ...data, status: status === 'in-progress' ? 'in_progress' : status as 'draft' | 'published' | 'completed' } });
    });
    res.json(scriptDetail(item));
  });
  router.delete('/:id', async (req, res) => {
    await prisma.$transaction(async (tx) => {
      const item = await tx.script.findUnique({ where: { id: String(req.params.id), ownerId, deletedAt: null } });
      if (!item) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      if (item.ownerId !== ownerId) throw new ApiError(404, 'not-found', '找不到這個劇本。');
      // 等待中或跑團中的房間在用這本劇本時不能刪除（script-library 規格 Delete and favorite）。
      const activeRooms = await tx.room.count({ where: { scriptId: item.id, status: { in: ['waiting', 'playing'] }, deletedAt: null } });
      if (activeRooms || item.status === 'in_progress') throw new ApiError(409, 'conflict', '這個劇本正在房間中使用，無法刪除');
      await tx.script.update({ where: { id: item.id, ownerId, deletedAt: null }, data: { deletedAt: new Date() } });
    });
    res.status(204).end();
  });
  return router;
}
