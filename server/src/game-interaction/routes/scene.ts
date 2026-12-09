// ============================================================
// 場景 API（規格 game-room-gm-tools / scene-assets）
//
//   GET    /api/v1/rooms/:roomCode/scene
//   PUT    /api/v1/rooms/:roomCode/scene                        { backgroundAssetId, caption? }   GM（caption 最多 50 字）
//   POST   /api/v1/rooms/:roomCode/scene/shown-assets           { assetId }                       GM
//   DELETE /api/v1/rooms/:roomCode/scene/shown-assets/:assetId                                    GM
// ============================================================
import { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { ApiError } from '../../errors.js'; // ① 帳號組的錯誤格式
import { requireGm, roomContext } from '../http.js';
import { getExistingRoomAssetIds, getRoomAsset } from '../other-groups.js'; // 素材是 ③ 劇本素材的資料
import type { Scene } from '../types.js';

const MAX_PORTRAITS = 3;
/** 場景標題最多幾字（畫面顯示「場景：<標題>」，規格沒寫上限，先訂 50） */
const MAX_CAPTION_LENGTH = 50;

async function getScene(prisma: PrismaClient, roomId: string): Promise<Scene> {
  const r = await prisma.roomScene.findUnique({ where: { roomId } });
  if (!r) return { backgroundAssetId: null, caption: '', shownPortraitIds: [], shownPropId: null };
  // 素材是 ③ 的資料，被刪掉時 id 可能還留在場景裡：
  //   立繪是陣列，資料庫沒辦法建外鍵；搬進專案的第一版也先不加外鍵（等 ③④ 的 model 合併後再補）
  // 所以讀的時候一律把已經不存在的素材拿掉
  const ids = [r.backgroundAssetId, r.shownPropId, ...r.shownPortraitIds].filter(
    (id): id is string => id !== null,
  );
  const existing = await getExistingRoomAssetIds(prisma, roomId, ids);
  const exists = (id: string | null) => id !== null && existing.has(id);
  const backgroundAssetId = exists(r.backgroundAssetId) ? r.backgroundAssetId : null;
  return {
    backgroundAssetId,
    // 背景不在了，標題也一起清掉，不然會顯示一個沒有背景的標題
    caption: backgroundAssetId ? r.caption : '',
    shownPortraitIds: r.shownPortraitIds.filter(exists),
    shownPropId: exists(r.shownPropId) ? r.shownPropId : null,
  };
}

async function saveScene(prisma: PrismaClient, roomId: string, scene: Scene) {
  await prisma.roomScene.upsert({
    where: { roomId },
    create: { roomId, ...scene },
    update: scene, // updatedAt 由 Prisma 自動更新（schema 的 @updatedAt）
  });
}

export function sceneRouter(prisma: PrismaClient) {
  const router = Router({ mergeParams: true });

  // 所有成員都能讀（晚到或重新整理的人也看得到目前場景）
  router.get('/', async (_req, res) => {
    res.json(await getScene(prisma, roomContext(res).roomId));
  });

  // 切換背景
  router.put('/', async (req, res) => {
    const ctx = roomContext(res);
    requireGm(ctx);
    const asset = await getRoomAsset(prisma, ctx.roomId, req.body?.backgroundAssetId);
    if (!asset || asset.category !== 'background') {
      throw new ApiError(400, 'validation', '請選擇這個房間的背景圖');
    }
    // 沒填標題就用素材名稱（太長就截斷）；有填就檢查長度
    const input = typeof req.body.caption === 'string' ? req.body.caption.trim() : '';
    if (input.length > MAX_CAPTION_LENGTH) {
      throw new ApiError(400, 'validation', `場景標題不能超過 ${MAX_CAPTION_LENGTH} 字`, {
        caption: `最多 ${MAX_CAPTION_LENGTH} 字`,
      });
    }
    const caption = input || asset.name.slice(0, MAX_CAPTION_LENGTH);
    const scene = { ...(await getScene(prisma, ctx.roomId)), backgroundAssetId: asset.id, caption };
    await saveScene(prisma, ctx.roomId, scene);
    // 之後接即時同步：scene.updated
    res.json(scene);
  });

  // 在場景上顯示立繪或道具
  router.post('/shown-assets', async (req, res) => {
    const ctx = roomContext(res);
    requireGm(ctx);
    const asset = await getRoomAsset(prisma, ctx.roomId, req.body?.assetId);
    if (!asset || asset.category === 'background') {
      throw new ApiError(400, 'validation', '請選擇這個房間的立繪或道具');
    }
    const scene = await getScene(prisma, ctx.roomId);
    if (asset.category === 'prop') {
      scene.shownPropId = asset.id; // 道具最多 1 個，新的直接取代
    } else if (!scene.shownPortraitIds.includes(asset.id)) {
      scene.shownPortraitIds.push(asset.id);
      if (scene.shownPortraitIds.length > MAX_PORTRAITS) scene.shownPortraitIds.shift(); // 第 4 張擠掉最舊的
    }
    await saveScene(prisma, ctx.roomId, scene);
    // 之後接即時同步：scene.updated
    res.json(scene);
  });

  // 隱藏立繪或道具
  router.delete('/shown-assets/:assetId', async (req, res) => {
    const ctx = roomContext(res);
    requireGm(ctx);
    const scene = await getScene(prisma, ctx.roomId);
    scene.shownPortraitIds = scene.shownPortraitIds.filter((id) => id !== req.params.assetId);
    if (scene.shownPropId === req.params.assetId) scene.shownPropId = null;
    await saveScene(prisma, ctx.roomId, scene);
    // 之後接即時同步：scene.updated
    res.json(scene);
  });

  return router;
}
