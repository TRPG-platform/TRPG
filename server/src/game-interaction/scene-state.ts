// ============================================================
// 場景狀態：分頭行動時，每位成員各自所在的場景（#197）
//   RoomScene         房間的開場場景
//   RoomMemberScene   移動過的成員；沒有這一列就沿用 RoomScene。GM 這一列 =「GM 正在看的場景」
//   RoomSceneOverlay  每個場景上展示中的立繪與道具，只有在這個場景的成員看得到
// 誰可以去哪個場景在 scene-access.ts。
// 權限在這裡過濾：玩家只拿得到自己的場景，前端不負責隱藏。
// ============================================================
import type { Prisma } from '../generated/prisma/client.js';

type Db = Pick<
  Prisma.TransactionClient,
  'roomScene' | 'roomMemberScene' | 'roomSceneOverlay' | 'roomSceneAccess' | 'roomMember'
>;

export interface SceneView {
  backgroundAssetId: string | null;
  caption: string;
  shownPortraitIds: string[];
  shownPropId: string | null;
}

const MAX_PORTRAITS = 3;

/** 某位成員目前所在的場景（只有背景和標題） */
export async function locate(db: Db, roomId: string, userId: string) {
  const own = await db.roomMemberScene.findUnique({ where: { roomId_userId: { roomId, userId } } });
  if (own) return { backgroundAssetId: own.backgroundAssetId, caption: own.caption };
  const room = await db.roomScene.findUnique({ where: { roomId } });
  return { backgroundAssetId: room?.backgroundAssetId ?? null, caption: room?.caption ?? '' };
}

/**
 * 一次查多位成員所在場景的背景（即時推送用，#259）：不管幾個人，固定查兩次。
 * 規則和 locate 一樣：有自己的場景就用自己的，沒有就用房間場景。
 */
export async function locateBackgrounds(db: Db, roomId: string, userIds: readonly string[]) {
  const [own, room] = await Promise.all([
    db.roomMemberScene.findMany({ where: { roomId, userId: { in: [...new Set(userIds)] } }, select: { userId: true, backgroundAssetId: true } }),
    db.roomScene.findUnique({ where: { roomId }, select: { backgroundAssetId: true } }),
  ]);
  const byUser = new Map(own.map((row) => [row.userId, row.backgroundAssetId]));
  return (userId: string): string | null => (byUser.has(userId) ? byUser.get(userId) ?? null : room?.backgroundAssetId ?? null);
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

/** 不在這個場景的玩家（不含 GM）；前端用來拿掉他們留下的立繪 */
export async function awayPlayerIds(db: Db, roomId: string, gmId: string, backgroundAssetId: string | null) {
  const players = await playerIdsOf(db, roomId, gmId);
  const sceneOf = await locateBackgrounds(db, roomId, players);
  return players.filter((id) => sceneOf(id) !== backgroundAssetId);
}

/** 把一位成員移到場景：GM 查看場景，或玩家自己前往；不影響其他人 */
export async function moveMember(
  db: Db, roomId: string, userId: string, scene: { backgroundAssetId: string; caption: string },
) {
  await db.roomMemberScene.upsert({
    where: { roomId_userId: { roomId, userId } },
    create: { roomId, userId, ...scene },
    update: scene,
  });
}

/** GM 在自己正在看的場景上展示或收回立繪、道具；只有在這個場景的成員看得到 */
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
  await db.roomSceneAccess.deleteMany({ where: { roomId, backgroundAssetId: assetId } });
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
