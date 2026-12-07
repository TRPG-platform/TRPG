import { Router } from 'express';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';
import { validateScriptContent, resolveScriptStatus } from './script-validation.js';

class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const emptyContent = { chapters: [], scenes: [], npcs: [] };
const textFields = ['title', 'ruleSystem', 'category', 'synopsis'] as const;
const numberFields = ['playerMin', 'playerMax', 'estimatedHoursMin', 'estimatedHoursMax'] as const;

function bodyData(body: unknown, create: boolean) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Expected an object');
  const input = body as Record<string, unknown>;
  const allowed = new Set<string>([...textFields, ...numberFields, 'tags', 'coverUrl', 'content', 'publish']);
  if (Object.keys(input).some((key) => !allowed.has(key))) throw new ApiError(400, 'Unknown or read-only field');
  const data: Prisma.ScriptUpdateInput = {};
  for (const key of textFields) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== 'string') throw new ApiError(400, `${key} must be text`);
    data[key] = input[key];
  }
  for (const key of numberFields) {
    const value = input[key];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 1)) {
      throw new ApiError(400, `${key} must be a positive integer or null`);
    }
    data[key] = value as number | null;
  }
  if (input.tags !== undefined) {
    if (!Array.isArray(input.tags) || input.tags.some((tag: unknown) => typeof tag !== 'string' || !tag.trim())) {
      throw new ApiError(400, 'tags must contain nonempty strings');
    }
    data.tags = [...new Set(input.tags as string[])];
  }
  if (input.coverUrl !== undefined) {
    if (input.coverUrl !== null && typeof input.coverUrl !== 'string') throw new ApiError(400, 'Invalid coverUrl');
    data.coverUrl = input.coverUrl as string | null;
  }
  if (create || input.content !== undefined) {
    try { validateScriptContent(input.content === undefined && create ? emptyContent : input.content); }
    catch (error) { throw new ApiError(400, error instanceof Error ? error.message : 'Invalid content'); }
    data.content = (input.content ?? emptyContent) as Prisma.InputJsonValue;
  }
  if (input.publish !== undefined && typeof input.publish !== 'boolean') throw new ApiError(400, 'publish must be boolean');
  return { input, data };
}

function ranges(value: { playerMin: number | null; playerMax: number | null; estimatedHoursMin: number | null; estimatedHoursMax: number | null }) {
  if ((value.playerMin !== null && value.playerMax !== null && value.playerMin > value.playerMax) ||
    (value.estimatedHoursMin !== null && value.estimatedHoursMax !== null && value.estimatedHoursMin > value.estimatedHoursMax)) {
    throw new ApiError(400, 'Minimum cannot exceed maximum');
  }
}

function wire<T extends { status: string }>(value: T) {
  return { ...value, status: value.status === 'in_progress' ? 'in-progress' : value.status };
}

export function scriptRouter(prisma: PrismaClient, ownerId: string) {
  const router = Router();
  router.get('/favorites', async (_req, res) => {
    const items = await prisma.scriptFavorite.findMany({
      where: { userId: ownerId, script: { ownerId } }, select: { scriptId: true },
    });
    res.json({ ids: items.map(item => item.scriptId) });
  });
  router.put('/:id/favorite', async (req, res) => {
    const scriptId = String(req.params.id);
    await prisma.$transaction(async tx => {
      const script = await tx.script.findUnique({ where: { id: scriptId } });
      if (!script) throw new ApiError(404, 'Script not found');
      if (script.ownerId !== ownerId) throw new ApiError(403, 'Forbidden');
      await tx.scriptFavorite.upsert({ where: { userId_scriptId: { userId: ownerId, scriptId } },
        create: { userId: ownerId, scriptId }, update: {} });
    });
    res.status(204).end();
  });
  router.delete('/:id/favorite', async (req, res) => {
    const scriptId = String(req.params.id);
    await prisma.$transaction(async tx => {
      const script = await tx.script.findUnique({ where: { id: scriptId } });
      if (!script) throw new ApiError(404, 'Script not found');
      if (script.ownerId !== ownerId) throw new ApiError(403, 'Forbidden');
      await tx.scriptFavorite.deleteMany({ where: { userId: ownerId, scriptId } });
    });
    res.status(204).end();
  });
  router.get('/', async (req, res) => {
    const query = req.query;
    const scalar = (key: string) => {
      const value = query[key];
      if (value !== undefined && typeof value !== 'string') throw new ApiError(400, `Invalid ${key}`);
      return value as string | undefined;
    };
    const pageText = scalar('page') ?? '1';
    if (!/^[1-9]\d*$/.test(pageText) || !Number.isSafeInteger(Number(pageText))) throw new ApiError(400, 'Invalid page');
    const page = Number(pageText);
    if (page > 1000000) throw new ApiError(400, 'Page too large');
    const sort = scalar('sort') ?? 'updatedAt';
    if (sort !== 'updatedAt' && sort !== 'createdAt') throw new ApiError(400, 'Invalid sort');
    const status = scalar('status');
    if (status && !['draft', 'published', 'in-progress', 'completed'].includes(status)) throw new ApiError(400, 'Invalid status');
    const tags = query.tags === undefined ? [] : typeof query.tags === 'string' ? [query.tags] : query.tags;
    if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || !tag.trim())) throw new ApiError(400, 'Invalid tags');
    const q = scalar('q')?.trim();
    const where: Prisma.ScriptWhereInput = {
      ownerId,
      ...(status ? { status: (status === 'in-progress' ? 'in_progress' : status) as 'draft' | 'published' | 'in_progress' | 'completed' } : {}),
      ...(scalar('ruleSystem') ? { ruleSystem: scalar('ruleSystem') } : {}),
      ...(tags.length ? { tags: { hasEvery: tags as string[] } } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { ruleSystem: { contains: q, mode: 'insensitive' } }, { tags: { has: q } }] } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.script.findMany({ where, orderBy: [{ [sort]: 'desc' }, { id: 'asc' }], skip: (page - 1) * 4, take: 4 }),
      prisma.script.count({ where }),
    ]);
    res.json({ items: items.map(({ content, ...item }) => {
      const scenes = content && typeof content === 'object' && !Array.isArray(content) ? content.scenes : undefined;
      const sceneCount = Array.isArray(scenes) ? scenes.filter(scene =>
        scene && typeof scene === 'object' && !Array.isArray(scene) && !scene.parentId).length : 0;
      return { ...wire(item), sceneCount };
    }), page, pageSize: 4, total });
  });
  router.get('/:id', async (req, res) => {
    const item = await prisma.script.findUnique({ where: { id: String(req.params.id) } });
    if (!item) throw new ApiError(404, 'Script not found');
    if (item.ownerId !== ownerId) throw new ApiError(403, 'Forbidden');
    res.json(wire(item));
  });
  router.post('/', async (req, res) => {
    const { input, data } = bodyData(req.body, true);
    const create = { ...data, ownerId, status: resolveScriptStatus(undefined, input.publish) } as Prisma.ScriptCreateInput;
    ranges({ playerMin: (input.playerMin as number | null) ?? null, playerMax: (input.playerMax as number | null) ?? null,
      estimatedHoursMin: (input.estimatedHoursMin as number | null) ?? null, estimatedHoursMax: (input.estimatedHoursMax as number | null) ?? null });
    const item = await prisma.script.create({ data: create });
    res.status(201).location(`/api/scripts/${item.id}`).json(wire(item));
  });
  router.patch('/:id', async (req, res) => {
    const { input, data } = bodyData(req.body, false);
    const item = await prisma.$transaction(async (tx) => {
      const current = await tx.script.findUnique({ where: { id: String(req.params.id) } });
      if (!current) throw new ApiError(404, 'Script not found');
      if (current.ownerId !== ownerId) throw new ApiError(403, 'Forbidden');
      const range = { ...current };
      for (const key of numberFields) if (input[key] !== undefined) range[key] = input[key] as number | null;
      ranges(range);
      const status = resolveScriptStatus(current.status === 'in_progress' ? 'in-progress' : current.status, input.publish);
      return tx.script.update({ where: { id: current.id }, data: { ...data, status: status === 'in-progress' ? 'in_progress' : status as 'draft' | 'published' | 'completed' } });
    });
    res.json(wire(item));
  });
  router.delete('/:id', async (req, res) => {
    await prisma.$transaction(async (tx) => {
      const item = await tx.script.findUnique({ where: { id: String(req.params.id) } });
      if (!item) throw new ApiError(404, 'Script not found');
      if (item.ownerId !== ownerId) throw new ApiError(403, 'Forbidden');
      // Room relations are not integrated yet; block known active scripts locally.
      if (item.status === 'in_progress') throw new ApiError(409, 'Script is in progress');
      await tx.script.delete({ where: { id: item.id } });
    });
    res.status(204).end();
  });
  return router;
}

export function scriptError(error: unknown) {
  if (error instanceof ApiError) return { status: error.status, message: error.message };
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') {
    return { status: 413, message: 'Request too large' };
  }
  if (error instanceof SyntaxError) return { status: 400, message: 'Invalid JSON' };
  return { status: 500, message: 'Unable to access script storage' };
}
