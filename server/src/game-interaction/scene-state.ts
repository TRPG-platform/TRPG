// ============================================================
// 場景狀態：分頭行動時，每位成員各自所在的場景（#票號）
//   RoomScene         房間的場景：開場、或 GM 切換給全部玩家的場景
//   RoomMemberScene   被單獨移動過的成員；沒有這一列就沿用 RoomScene。GM 這一列 =「GM 最後切換的場景」
//   RoomSceneOverlay  每個場景上展示中的立繪與道具，只有在這個場景的成員看得到
// 權限在這裡過濾：玩家只拿得到自己的場景，前端不負責隱藏。
// ============================================================
import type { Prisma } from '../generated/prisma/client.js';

type Db = Pick<Prisma.TransactionClient, 'roomScene' | 'roomMemberScene' | 'roomSceneOverlay' | 'roomMember'>;

export interface SceneView {
  backgroundAssetId: string | null;
  caption: string;
  shownPortraitIds: string[];
  shownPropId: string | null;
}

export interface MemberScene {
  userId: string;
  backgroundAssetId: string | null;
  caption: string;
}

const MAX_PORTRAITS = 3;

/** 某位成員目前所在的場景（只有背景和標題） */
async function locate(db: Db, roomId: string, userId: string) {
  const own = await db.roomMemberScene.findUnique({ where: { roomId_userId: { roomId, userId } } });
  if (own) return { backgroundAssetId: own.backgroundAssetId, caption: own.caption };
  const room = await db.roomScene.findUnique({ where: { roomId } });
  return { backgroundAssetId: room?.backgroundAssetId ?? null, caption: room?.caption ?? '' };
}

/**
 * 某個場景上展示中的立繪與道具。
 * 舊資料只存在 RoomScene：還沒有 overlay 列、而且是房間場景時，沿用 RoomScene 的立繪與道具。
 */
async function overlayOf(db: Db, roomId: string, backgroundAssetId: string | null) {
  if (!backgroundAssetId) return { shownPortraitIds: [], shownPropId: null };
  const row = await db.roomSceneOverlay.findUnique({
    where: { roomId_backgroundAssetId: { roomId, backgroundAssetId } },
  });
  if (row) return { shownPortraitIds: row.shownPortraitIds, shownPropId: row.shownPropId };
  const room = await db.roomScene.findUnique({ where: { roomId } });
  if (room?.backgroundAssetId === backgroundAssetId) {
    return { shownPortraitIds: room.shownPortraitIds, shownPropId: room.shownPropId };
  }
  return { shownPortraitIds: [], shownPropId: null };
}

/** 這位成員看得到的場景：自己所在的背景、標題，以及那個場景上的立繪與道具 */
export async function sceneFor(db: Db, roomId: string, userId: string): Promise<SceneView> {
  const place = await locate(db, roomId, userId);
  return { ...place, ...(await overlayOf(db, roomId, place.backgroundAssetId)) };
}

/** 房間裡的玩家（不含 GM） */
export async function playerIdsOf(db: Db, roomId: string, gmId: string) {
  const members = await db.roomMember.findMany({ where: { roomId }, select: { userId: true } });
  return members.map((member) => member.userId).filter((id) => id !== gmId);
}

/** 只給 GM：每位玩家目前所在的場景 */
export async function memberScenes(db: Db, roomId: string, gmId: string): Promise<MemberScene[]> {
  const players = await playerIdsOf(db, roomId, gmId);
  return Promise.all(players.map(async (userId) => ({ userId, ...(await locate(db, roomId, userId)) })));
}

/** 舊資料的立繪與道具還在 RoomScene 上時，先搬到 overlay，換背景後才不會跟著跑到新場景 */
async function keepLegacyOverlay(db: Db, roomId: string) {
  const room = await db.roomScene.findUnique({ where: { roomId } });
  if (!room?.backgroundAssetId || (room.shownPortraitIds.length === 0 && !room.shownPropId)) return;
  const key = { roomId_backgroundAssetId: { roomId, backgroundAssetId: room.backgroundAssetId } };
  const existing = await db.roomSceneOverlay.findUnique({ where: key });
  if (!existing) {
    await db.roomSceneOverlay.create({ data: {
      roomId, backgroundAssetId: room.backgroundAssetId,
      shownPortraitIds: room.shownPortraitIds, shownPropId: room.shownPropId,
    } });
  }
  await db.roomScene.update({ where: { roomId }, data: { shownPortraitIds: [], shownPropId: null } });
}

/**
 * GM 切換場景。
 * playerIds 沒帶：全部玩家（和 GM）都移過去，清掉個別的場景，改用 RoomScene。
 * playerIds 有帶：只移動這些玩家，其他玩家留在原本的場景；GM 也移過去（GM 最後切換的場景）。
 */
export async function moveToScene(
  db: Db, roomId: string, gmId: string,
  scene: { backgroundAssetId: string; caption: string },
  playerIds?: readonly string[],
) {
  if (!playerIds) {
    await keepLegacyOverlay(db, roomId);
    await db.roomScene.upsert({ where: { roomId }, create: { roomId, ...scene }, update: scene });
    await db.roomMemberScene.deleteMany({ where: { roomId } });
    return;
  }
  for (const userId of [...playerIds, gmId]) {
    await db.roomMemberScene.upsert({
      where: { roomId_userId: { roomId, userId } },
      create: { roomId, userId, ...scene },
      update: scene,
    });
  }
}

/** GM 在自己最後切換的場景上展示或收回立繪、道具；只有在這個場景的成員看得到 */
export async function changeOverlay(
  db: Db, roomId: string, gmId: string,
  asset: { id: string; category: string }, action: 'show' | 'hide',
) {
  const { backgroundAssetId } = await locate(db, roomId, gmId);
  if (!backgroundAssetId) return false;
  const current = await overlayOf(db, roomId, backgroundAssetId);
  const portraits = current.shownPortraitIds.filter((id) => id !== asset.id);
  const data = asset.category === 'portrait'
    ? { shownPortraitIds: action === 'show' ? [...portraits, asset.id].slice(-MAX_PORTRAITS) : portraits }
    : { shownPropId: action === 'show' ? asset.id : current.shownPropId === asset.id ? null : current.shownPropId };
  await db.roomSceneOverlay.upsert({
    where: { roomId_backgroundAssetId: { roomId, backgroundAssetId } },
    create: { roomId, backgroundAssetId, ...current, ...data },
    update: data,
  });
  return true;
}

/** 素材被刪除時，清掉指到它的場景、立繪與道具 */
export async function forgetAsset(db: Db, roomId: string, assetId: string) {
  await db.roomMemberScene.deleteMany({ where: { roomId, backgroundAssetId: assetId } });
  await db.roomSceneOverlay.deleteMany({ where: { roomId, backgroundAssetId: assetId } });
  const overlays = await db.roomSceneOverlay.findMany({ where: { roomId } });
  for (const overlay of overlays) {
    if (!overlay.shownPortraitIds.includes(assetId) && overlay.shownPropId !== assetId) continue;
    await db.roomSceneOverlay.update({
      where: { roomId_backgroundAssetId: { roomId, backgroundAssetId: overlay.backgroundAssetId } },
      data: {
        shownPortraitIds: overlay.shownPortraitIds.filter((id) => id !== assetId),
        ...(overlay.shownPropId === assetId ? { shownPropId: null } : {}),
      },
    });
  }
}
