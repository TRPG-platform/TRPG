import { Router, raw } from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { ApiError } from '../errors.js';
import { scriptDetail } from './script-serializer.js';
import { scriptImageType } from './script-image-api.js';
import { validateScriptContent } from './script-validation.js';
import { validateScriptFields } from './script-fields.js';

export const TRANSFER_LIMIT = 100 * 1024 * 1024;
const defaultRoot = fileURLToPath(new URL('../../uploads/', import.meta.url));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern = /^[a-f0-9]{64}$/;
const fieldNames = ['title', 'ruleSystem', 'category', 'synopsis', 'tags', 'playerMin', 'playerMax', 'estimatedHoursMin', 'estimatedHoursMax', 'coverUrl', 'content'] as const;
type Document = Record<string, unknown>;
type Asset = { id: string; data: string };
type Package = { format: 'takoyaki-scripts'; version: 1; scripts: Document[]; images: Asset[] };
const object = (value: unknown): value is Document => !!value && typeof value === 'object' && !Array.isArray(value);
function invalid(message: string): never { throw new ApiError(400, 'validation', message); }
const directory = (root: string, ownerId: string) => join(root, 'script-images', createHash('sha256').update(ownerId).digest('hex'));
const pick = (source: Document): Document => Object.fromEntries(fieldNames.map(key => [key, source[key]]));

function imageFields(doc: Document): { value: unknown; set: (url: string) => void; cover: boolean }[] {
  const content = doc.content as { scenes: Document[]; npcs: Document[] };
  return [
    { value: doc.coverUrl, set: (url: string) => { doc.coverUrl = url; }, cover: true },
    ...[...content.scenes, ...content.npcs].map(entry => ({ value: entry.imageUrl, set: (url: string) => { entry.imageUrl = url; }, cover: false })),
  ];
}

export function parseScriptPackage(value: unknown): Package {
  if (!object(value) || value.format !== 'takoyaki-scripts' || value.version !== 1 || !Array.isArray(value.scripts) || value.scripts.length < 1 || value.scripts.length > 20 || !Array.isArray(value.images)) invalid('請選擇有效的 TAKOYAKI 劇本 JSON 檔（1–20 份）。');
  if (value.images.length > 1000) invalid('圖片數量超過上限。');
  const images = new Map<string, { bytes: Buffer; extension: string }>();
  for (const image of value.images) {
    if (!object(image) || typeof image.id !== 'string' || !/^asset-\d+$/.test(image.id) || images.has(image.id) || typeof image.data !== 'string' || image.data.length > 7 * 1024 * 1024 || !/^[A-Za-z0-9+/]*={0,2}$/.test(image.data)) invalid('圖片資料格式不正確。');
    const bytes = Buffer.from(image.data, 'base64');
    if (bytes.toString('base64') !== image.data) invalid('圖片 base64 不完整。');
    const extension = scriptImageType(bytes);
    if (!extension || bytes.length > 5 * 1024 * 1024) invalid('圖片格式或大小不正確。');
    images.set(image.id, { bytes, extension });
  }
  const scripts = value.scripts.map((entry: unknown) => {
    if (!object(entry) || fieldNames.some(key => entry[key] === undefined)) invalid('劇本資料不完整。');
    const doc = structuredClone(pick(entry));
    try { validateScriptContent(doc.content); } catch { invalid('章節、場景或 NPC 格式不正確。'); }
    const validation = structuredClone(doc);
    for (const field of imageFields(validation)) {
      if (field.value === undefined || field.value === null || field.value === '') continue;
      if (typeof field.value !== 'string' || !field.value.startsWith('asset:')) invalid('圖片必須包含在劇本檔內。');
      const asset = images.get(field.value.slice(6));
      if (!asset || asset.bytes.length > (field.cover ? 5 : 2) * 1024 * 1024) invalid('找不到圖片，或圖片超過欄位限制。');
      field.set('/api/v1/scripts/images/00000000-0000-4000-8000-000000000001.' + asset.extension);
    }
    try { validateScriptFields(validation); } catch (error) { invalid(error instanceof Error ? error.message : '劇本欄位不正確。'); }
    return doc;
  });
  return { format: 'takoyaki-scripts', version: 1, scripts, images: value.images as Asset[] };
}

export async function exportScriptPackage(prisma: PrismaClient, ownerId: string, ids: unknown, root = defaultRoot): Promise<Package> {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 20 || ids.some(id => typeof id !== 'string' || !uuid.test(id)) || new Set(ids).size !== ids.length) invalid('請選取 1–20 份劇本。');
  const rows = await prisma.script.findMany({ where: { id: { in: ids }, ownerId, deletedAt: null } });
  if (rows.length !== ids.length || rows.some(row => row.ownerId !== ownerId || row.deletedAt)) throw new ApiError(404, 'not-found', '找不到選取的劇本，請重新整理。');
  const images: Asset[] = [];
  const references = new Map<string, string>();
  let byteCount = 0;
  const scripts: Document[] = [];
  for (const id of ids) {
    const row = rows.find(item => item.id === id)!;
    const doc = pick(scriptDetail(row) as unknown as Document);
    for (const field of imageFields(doc)) {
      if (!field.value) continue;
      if (typeof field.value !== 'string') invalid('圖片網址不正確。');
      const match = /^\/api\/(?:(?:v1\/)?script-images|v1\/scripts\/images)\/([0-9a-f-]{36}\.(?:png|jpg|webp))$/.exec(field.value);
      if (!match || !uuid.test(match[1].slice(0, 36))) throw new ApiError(409, 'conflict', '請先將外部圖片重新上傳，再分享或匯出。');
      let key = references.get(match[1]);
      if (!key) {
        let bytes: Buffer;
        try { bytes = await readFile(join(directory(root, ownerId), match[1])); }
        catch { throw new ApiError(409, 'conflict', '劇本有無法讀取的圖片，請重新上傳。'); }
        if (!scriptImageType(bytes) || bytes.length > (field.cover ? 5 : 2) * 1024 * 1024) invalid('圖片無法完整匯出。');
        byteCount += Math.ceil(bytes.length / 3) * 4;
        if (byteCount > TRANSFER_LIMIT - 1024 * 1024) throw new ApiError(413, 'transfer-too-large', '劇本包超過 100 MB，請減少選取數量。');
        key = 'asset-' + images.length;
        references.set(match[1], key);
        images.push({ id: key, data: bytes.toString('base64') });
      }
      field.set('asset:' + key);
    }
    scripts.push(doc);
  }
  const result = { format: 'takoyaki-scripts' as const, version: 1 as const, scripts, images };
  if (Buffer.byteLength(JSON.stringify(result)) > TRANSFER_LIMIT) throw new ApiError(413, 'transfer-too-large', '劇本包超過 100 MB。');
  return parseScriptPackage(result);
}

/** status：匯入後的狀態。玩家自己匯入一律是草稿，範例劇本（#362）是已發布。 */
export async function importScriptPackage(prisma: PrismaClient, ownerId: string, value: unknown, root = defaultRoot, status: 'draft' | 'published' = 'draft') {
  const pack = parseScriptPackage(value);
  const folder = directory(root, ownerId);
  const created: string[] = [];
  const urls = new Map<string, string>();
  try {
    await mkdir(folder, { recursive: true });
    for (const doc of pack.scripts) for (const field of imageFields(doc)) {
      if (!field.value) continue;
      const key = (field.value as string).slice(6);
      let url = urls.get(key);
      if (!url) {
        const bytes = Buffer.from(pack.images.find(asset => asset.id === key)!.data, 'base64');
        const name = randomUUID() + '.' + scriptImageType(bytes);
        const target = join(folder, name);
        await writeFile(target, bytes, { flag: 'wx' });
        created.push(target);
        url = '/api/v1/scripts/images/' + name;
        urls.set(key, url);
      }
      field.set(url);
    }
    const records = await prisma.$transaction(async tx => {
      const result = [];
      for (const doc of pack.scripts) {
        result.push(await tx.script.create({ data: { ...doc, ownerId, status, content: doc.content as Prisma.InputJsonValue } as Prisma.ScriptCreateInput }));
      }
      return result;
    });
    return { ids: records.map(record => record.id), count: records.length };
  } catch (error) {
    await Promise.all(created.map(file => unlink(file).catch(() => {})));
    throw error;
  }
}

export function scriptTransferRouter(prisma: PrismaClient, ownerId: string, root = defaultRoot) {
  const router = Router();
  const shareFolder = join(root, '.script-shares');
  router.post('/export', async (req, res) => {
    const pack = await exportScriptPackage(prisma, ownerId, req.body?.ids, root);
    res.set('Cache-Control', 'no-store').set('Content-Disposition', 'attachment; filename="takoyaki-scripts.json"').json(pack);
  });
  router.post('/import', raw({ type: 'application/octet-stream', limit: TRANSFER_LIMIT, inflate: false }), async (req, res) => {
    if (!Buffer.isBuffer(req.body)) invalid('請上傳劇本 JSON 檔。');
    let pack: unknown;
    try { pack = JSON.parse(req.body.toString('utf8')); } catch { invalid('無法解析劇本 JSON 檔。'); }
    res.status(201).json(await importScriptPackage(prisma, ownerId, pack, root));
  });
  router.post('/shares', async (req, res) => {
    const pack = await exportScriptPackage(prisma, ownerId, req.body?.ids, root);
    const token = randomBytes(32).toString('hex');
    await mkdir(shareFolder, { recursive: true });
    await writeFile(join(shareFolder, token + '.json'), JSON.stringify({ ownerId, package: pack }), { flag: 'wx' });
    res.status(201).set('Cache-Control', 'no-store').json({ token, titles: pack.scripts.map(doc => doc.title) });
  });
  router.get('/shares/:token', async (req, res) => {
    const share = await readShare(prisma, root, String(req.params.token));
    res.set('Cache-Control', 'no-store').json({ titles: share.package.scripts.map(doc => doc.title) });
  });
  router.post('/shares/:token/import', async (req, res) => {
    const share = await readShare(prisma, root, String(req.params.token));
    res.status(201).json(await importScriptPackage(prisma, ownerId, share.package, root));
  });
  router.delete('/shares/:token', async (req, res) => {
    const token = String(req.params.token);
    const share = await readShare(prisma, root, token);
    if (share.ownerId !== ownerId) throw new ApiError(404, 'not-found', '分享連結不存在。');
    await unlink(join(shareFolder, token + '.json'));
    res.status(204).end();
  });
  router.use((error: unknown, _req: import('express').Request, _res: import('express').Response, next: import('express').NextFunction) => {
    if (object(error) && error.type === 'entity.too.large') return next(new ApiError(413, 'transfer-too-large', '劇本包超過 100 MB。'));
    next(error);
  });
  return router;
}

async function readShare(prisma: PrismaClient, root: string, token: string) {
    if (!tokenPattern.test(token)) throw new ApiError(404, 'not-found', '分享連結不存在或已撤銷。');
    try {
      const share = JSON.parse(await readFile(join(root, '.script-shares', token + '.json'), 'utf8')) as { ownerId: string; package: Package };
      if (!await prisma.user.findFirst({ where: { id: share.ownerId, deletedAt: null }, select: { id: true } })) throw new Error('deleted owner');
      return share;
    } catch { throw new ApiError(404, 'not-found', '分享連結不存在或已撤銷。'); }
  }

export function scriptSharePreviewRouter(prisma: PrismaClient, root = defaultRoot) {
  const router = Router();
  router.get('/:token', async (req, res) => {
    const share = await readShare(prisma, root, String(req.params.token));
    res.set('Cache-Control', 'no-store').json({ titles: share.package.scripts.map(doc => doc.title) });
  });
  return router;
}
