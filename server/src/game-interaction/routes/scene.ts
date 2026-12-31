import { Router, type Request } from 'express';
import type { Server } from 'socket.io';
import { publishRoomChange } from '../../realtime/socket.js';
import multer from 'multer';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { UPLOADS_DIR } from '../../uploads.js';
import { ApiError } from '../../errors.js';
import type { Prisma, PrismaClient, RoomAsset } from '../../generated/prisma/client.js';
import { scriptBackgrounds } from '../../scripts/script-backgrounds.js';
import { scriptImageType } from '../../scripts/script-image-api.js';
import { isUuid, requireGm, roomContext } from '../http.js';
import { canGo, changeAccess, goToScene, memberScenes, openScenesOf } from '../scene-access.js';
import { forgetPlayer, recentSpeakers } from '../scene-speakers.js';
import { awayPlayerIds, changeOverlay, forgetAsset, moveMember, sceneFor } from '../scene-state.js';

const STORAGE = join(UPLOADS_DIR, '.room-assets');
const CATEGORIES = ['background', 'portrait', 'prop'];
const MEDIA = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 } }).single('file');

function toAsset(asset: RoomAsset) {
  return { id: asset.id, name: asset.name, category: asset.category, uploaderId: asset.uploaderId };
}


async function lockRoom(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<Array<{ status: string; settings: { disallowPlayerUploads?: boolean } }>>
    `SELECT status::text, settings FROM rooms WHERE id = ${id}::uuid AND deleted_at IS NULL FOR UPDATE`;
  const room = rows[0];
  if (!room || room.status === 'ended') throw new ApiError(409, 'conflict', '房間已結束');
  return room;
}

async function notifyRoom(req: Request, prisma: PrismaClient) {
  const io = req.app.locals.realtime as Server | undefined;
  const code = req.params.roomCode;
  if (!io || typeof code !== 'string') return;
  try { await publishRoomChange(io, prisma, code.toUpperCase()); }
  catch { console.error('場景已儲存，無法發送房間更新通知'); }
}

export function roomAssetsRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });
  router.get('/', async (_req, res) => {
    const ctx = roomContext(res);
    const assets = await prisma.roomAsset.findMany({
      where: { roomId: ctx.roomId, deletedAt: null, ...(ctx.isGm ? {} : { uploaderId: ctx.userId }) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const scriptAssets = ctx.isGm ? await scriptBackgrounds(prisma, ctx.roomId) : [];
    res.json([
      ...scriptAssets.map(({ id, name, category }) => ({ id, name, category, uploaderId: null })),
      ...assets.map(toAsset),
    ]);
  });

  router.post('/', (req, res, next) => {
    upload(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError) {
        next(new ApiError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'validation', '請上傳一張不超過 5 MB 的圖片'));
      } else next(error);
    });
  }, async (req, res) => {
    const ctx = roomContext(res);
    const category = req.body?.category;
    const file = req.file;
    if (!CATEGORIES.includes(category) || !file) throw new ApiError(400, 'validation', '請選擇素材類別和圖片');
    const type = scriptImageType(file.buffer);
    if (!type) throw new ApiError(415, 'unsupported-image', '素材必須是 JPG、PNG 或 WebP');
    const id = randomUUID();
    const path = join(STORAGE, id);
    await mkdir(STORAGE, { recursive: true });
    await writeFile(path, file.buffer, { flag: 'wx' });
    try {
      const asset = await prisma.$transaction(async (tx) => {
        const room = await lockRoom(tx, ctx.roomId);
        if (!ctx.isGm && room.settings.disallowPlayerUploads !== false) {
          throw new ApiError(403, 'forbidden', '房間未開放玩家上傳素材');
        }
        const count = await tx.roomAsset.count({ where: { roomId: ctx.roomId, deletedAt: null } });
        if (count >= 40) throw new ApiError(409, 'asset-limit', '素材數量已達上限 40');
        await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
        return tx.roomAsset.create({ data: {
          id, roomId: ctx.roomId, uploaderId: ctx.userId, category, mimeType: MEDIA[type],
          name: file.originalname.trim().slice(0, 120) || '素材',
        } });
      });
      await notifyRoom(req, prisma);
      res.status(201).json(toAsset(asset));
    } catch (error) {
      await unlink(path).catch(() => undefined);
      throw error;
    }
  });

  router.get('/:id/file', async (req, res) => {
    const ctx = roomContext(res);
    const { id } = req.params;
    if (!isUuid(id)) throw new ApiError(404, 'not-found', '找不到素材');
    const asset = await prisma.roomAsset.findFirst({ where: { id, roomId: ctx.roomId, deletedAt: null } });
    if (!ctx.isGm && asset?.uploaderId !== ctx.userId) {
      // 玩家只讀得到自己所在場景的背景、立繪與道具，和 GM 開放給自己的場景背景；其他一律當作找不到
      const scene = await sceneFor(prisma, ctx.roomId, ctx.userId);
      const shown = scene.backgroundAssetId === id || scene.shownPropId === id || scene.shownPortraitIds.includes(id)
        || await canGo(prisma, ctx.roomId, ctx.userId, id);
      if (!shown) throw new ApiError(404, 'not-found', '找不到素材');
    }
    const scriptAsset = asset ? undefined : (await scriptBackgrounds(prisma, ctx.roomId)).find((item) => item.id === id);
    if (!asset && !scriptAsset) throw new ApiError(404, 'not-found', '找不到素材');
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    if (scriptAsset && !scriptAsset.filename) {
      res.redirect(scriptAsset.imageUrl);
      return;
    }
    const filePath = asset ? join(STORAGE, asset.id) : join(
      UPLOADS_DIR, 'script-images', createHash('sha256').update(scriptAsset!.ownerId).digest('hex'), scriptAsset!.filename!,
    );
    const bytes = await readFile(filePath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') throw new ApiError(404, 'not-found', '找不到素材');
      throw error;
    });
    res.type(asset?.mimeType ?? scriptAsset!.filename!).send(bytes);
  });

  router.delete('/:id', async (req, res) => {
    const ctx = roomContext(res);
    const { id } = req.params;
    if (!isUuid(id)) throw new ApiError(404, 'not-found', '找不到素材');
    await prisma.$transaction(async (tx) => {
      await lockRoom(tx, ctx.roomId);
      const asset = await tx.roomAsset.findFirst({ where: { id, roomId: ctx.roomId, deletedAt: null } });
      if (!asset) throw new ApiError(404, 'not-found', '找不到素材');
      if (!ctx.isGm && asset.uploaderId !== ctx.userId) throw new ApiError(403, 'forbidden', '不能刪除這個素材');
      await tx.roomAsset.update({ where: { id }, data: { deletedAt: new Date() } });
      const scene = await tx.roomScene.findUnique({ where: { roomId: ctx.roomId } });
      await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
      await forgetAsset(tx, ctx.roomId, id);
      if (!scene) return;
      const wasBackground = scene.backgroundAssetId === id;
      await tx.roomScene.update({ where: { roomId: ctx.roomId }, data: {
        ...(wasBackground ? { backgroundAssetId: null, caption: '' } : {}),
        shownPortraitIds: scene.shownPortraitIds.filter((item) => item !== id),
        ...(scene.shownPropId === id ? { shownPropId: null } : {}),
      } });
    });
    await notifyRoom(req, prisma);
    res.sendStatus(204);
  });
  return router;
}

export function roomSceneRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });
  router.get('/', async (_req, res) => {
    const ctx = roomContext(res);
    // 玩家只拿到自己所在和可以去的場景；GM 拿到自己正在看的場景，另外加上每位玩家在哪、可以去哪
    const view = await sceneFor(prisma, ctx.roomId, ctx.userId);
    // speakers：這個場景最後發言的一位 NPC 和兩位玩家，進房間時補上立繪（#213）
    // awayPlayerIds：不在這個場景的玩家，拿掉他們留下的立繪；只說不在這裡，不說在哪裡
    const away = await awayPlayerIds(prisma, ctx.roomId, ctx.rules.gmId, view.backgroundAssetId);
    const speakers = recentSpeakers(ctx.roomId, view.backgroundAssetId)
      .filter((speaker) => speaker.speakerNpcId !== null || !away.includes(speaker.senderId));
    const scene = { ...view, speakers, awayPlayerIds: away };
    res.json(ctx.isGm
      ? { ...scene, memberScenes: await memberScenes(prisma, ctx.roomId, ctx.userId) }
      : { ...scene, openScenes: await openScenesOf(prisma, ctx.roomId, ctx.userId) });
  });
  router.patch('/', async (req, res) => {
    const ctx = roomContext(res);
    requireGm(ctx);
    const { action, assetId, caption } = req.body ?? {};
    if (!['background', 'show', 'hide'].includes(action) || !isUuid(assetId) ||
        (caption !== undefined && (typeof caption !== 'string' || caption.trim().length > 50))) {
      throw new ApiError(400, 'validation', '場景操作或標題不正確');
    }
    await prisma.$transaction(async (tx) => {
      await lockRoom(tx, ctx.roomId);
      const asset = await tx.roomAsset.findFirst({ where: { id: assetId, roomId: ctx.roomId, deletedAt: null } })
        ?? (action === 'background' ? (await scriptBackgrounds(tx, ctx.roomId)).find((item) => item.id === assetId) : undefined);
      if (!asset) throw new ApiError(404, 'not-found', '找不到素材');
      if ((action === 'background') !== (asset.category === 'background')) {
        throw new ApiError(400, 'validation', '素材類別與場景操作不符');
      }
      if (asset.category === 'background') {
        // GM 查看場景：只換 GM 自己的畫面，玩家由自己決定要去哪裡
        await moveMember(tx, ctx.roomId, ctx.userId,
          { backgroundAssetId: assetId, caption: caption?.trim() || asset.name.slice(0, 50) });
        await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
        return;
      }
      // 立繪、道具放在 GM 正在看的場景上；還沒有任何場景時，沿用舊的做法存在房間場景
      if (await changeOverlay(tx, ctx.roomId, ctx.userId, asset, action)) {
        await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
        return;
      }
      const current = await tx.roomScene.findUnique({ where: { roomId: ctx.roomId } });
      const portraits = current?.shownPortraitIds.filter((item) => item !== assetId) ?? [];
      let data: Prisma.RoomSceneUncheckedCreateInput;
      if (asset.category === 'portrait') {
        data = { roomId: ctx.roomId, shownPortraitIds: action === 'show' ? [...portraits, assetId].slice(-3) : portraits };
      } else {
        data = { roomId: ctx.roomId, shownPropId: action === 'show' ? assetId : current?.shownPropId === assetId ? null : current?.shownPropId };
      }
      await tx.roomScene.upsert({ where: { roomId: ctx.roomId }, create: data, update: data });
      await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
    });
    await notifyRoom(req, prisma);
    res.sendStatus(204);
  });

  // GM 開放或取消開放場景給玩家
  router.patch('/access', async (req, res) => {
    const ctx = roomContext(res);
    requireGm(ctx);
    const { assetId, playerIds, isOpen } = req.body ?? {};
    if (!isUuid(assetId) || typeof isOpen !== 'boolean') throw new ApiError(400, 'validation', '場景資料不正確');
    if (!Array.isArray(playerIds) || playerIds.length === 0 || !playerIds.every(isUuid) ||
        new Set(playerIds).size !== playerIds.length) {
      throw new ApiError(400, 'validation', '請至少選擇一位玩家');
    }
    await prisma.$transaction(async (tx) => {
      await lockRoom(tx, ctx.roomId);
      await changeAccess(tx, ctx.roomId, ctx.userId, assetId, playerIds, isOpen);
      await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
    });
    await notifyRoom(req, prisma);
    res.sendStatus(204);
  });

  // 玩家自己前往 GM 開放的場景
  router.patch('/me', async (req, res) => {
    const ctx = roomContext(res);
    if (ctx.isGm) throw new ApiError(403, 'forbidden', '只有玩家可以這樣做');
    const { assetId } = req.body ?? {};
    if (!isUuid(assetId)) throw new ApiError(400, 'validation', '場景資料不正確');
    await prisma.$transaction(async (tx) => {
      await lockRoom(tx, ctx.roomId);
      await goToScene(tx, ctx.roomId, ctx.userId, assetId);
      await tx.room.update({ where: { id: ctx.roomId }, data: { version: { increment: 1 } } });
    });
    forgetPlayer(ctx.roomId, ctx.userId, assetId);
    await notifyRoom(req, prisma);
    res.sendStatus(204);
  });
  return router;
}
