// ============================================================
// 場景開放：GM 設定每位玩家可以去哪些場景，玩家自己決定要不要去（#197）
//   RoomSceneAccess   一位玩家、一個場景一列
// 玩家目前所在的場景一律視為已開放：第一次開放別的場景時，會先補上目前場景那一列，
// 玩家離開後才回得去，舊房間也不用轉資料。
// ============================================================
import type { Prisma } from '../generated/prisma/client.js';
import { ApiError } from '../errors.js';
import { scriptBackgrounds } from '../scripts/script-backgrounds.js';
import { locate, moveMember, playerIdsOf } from './scene-state.js';

type Tx = Prisma.TransactionClient;

export interface OpenScene {
  id: string;
  name: string;
  /** 開放後還沒去過 */
  isNew: boolean;
}

export interface MemberScene {
  userId: string;
  backgroundAssetId: string | null;
  caption: string;
  openSceneIds: string[];
}

/** 房間可以用的背景：上傳的背景，加上劇本裡有圖片的場景 */
async function backgrounds(db: Tx, roomId: string) {
  const uploaded = await db.roomAsset.findMany({ where: { roomId, category: 'background', deletedAt: null } });
  return [...uploaded, ...(await scriptBackgrounds(db, roomId))].map(({ id, name }) => ({ id, name }));
}

async function accessRows(db: Tx, roomId: string, userId: string) {
  return db.roomSceneAccess.findMany({
    where: { roomId, userId },
    orderBy: [{ createdAt: 'asc' }, { backgroundAssetId: 'asc' }],
  });
}

const keyOf = (roomId: string, userId: string, backgroundAssetId: string) => ({
  roomId_userId_backgroundAssetId: { roomId, userId, backgroundAssetId },
});

/** 這位玩家能不能去這個場景（不含目前所在的場景） */
export async function canGo(db: Tx, roomId: string, userId: string, sceneId: string) {
  return (await db.roomSceneAccess.findUnique({ where: keyOf(roomId, userId, sceneId) })) !== null;
}

/** 給玩家自己：可以去的場景，照開放的先後排；目前所在的場景一定在裡面 */
export async function openScenesOf(db: Tx, roomId: string, userId: string): Promise<OpenScene[]> {
  const place = await locate(db, roomId, userId);
  const names = new Map((await backgrounds(db, roomId)).map((item) => [item.id, item.name]));
  const scenes = (await accessRows(db, roomId, userId)).flatMap((row) => {
    const name = names.get(row.backgroundAssetId);
    return name === undefined ? [] : [{ id: row.backgroundAssetId, name, isNew: !row.isVisited }];
  });
  const here = place.backgroundAssetId;
  if (here && !scenes.some((scene) => scene.id === here)) {
    scenes.unshift({ id: here, name: names.get(here) ?? place.caption, isNew: false });
  }
  return scenes;
}

/** 只給 GM：每位玩家目前所在的場景，和可以去的場景 */
export async function memberScenes(db: Tx, roomId: string, gmId: string): Promise<MemberScene[]> {
  const players = await playerIdsOf(db, roomId, gmId);
  return Promise.all(players.map(async (userId) => {
    const place = await locate(db, roomId, userId);
    const ids = (await accessRows(db, roomId, userId)).map((row) => row.backgroundAssetId);
    const here = place.backgroundAssetId;
    return { userId, ...place, openSceneIds: here && !ids.includes(here) ? [here, ...ids] : ids };
  }));
}

/** GM 開放或取消開放場景；只改「可以去哪裡」，不移動任何人 */
export async function changeAccess(
  tx: Tx, roomId: string, gmId: string, sceneId: string, playerIds: readonly string[], isOpen: boolean,
) {
  const players = new Set(await playerIdsOf(tx, roomId, gmId));
  if (!playerIds.every((id) => players.has(id))) throw new ApiError(400, 'validation', '只能選擇這個房間的玩家');
  if (!(await backgrounds(tx, roomId)).some((item) => item.id === sceneId)) {
    throw new ApiError(404, 'not-found', '找不到場景');
  }
  const places = new Map<string, string | null>();
  for (const userId of playerIds) places.set(userId, (await locate(tx, roomId, userId)).backgroundAssetId);
  if (!isOpen) {
    if ([...places.values()].includes(sceneId)) {
      throw new ApiError(409, 'conflict', '玩家正在這個場景，離開後才能取消開放');
    }
    await tx.roomSceneAccess.deleteMany({
      where: { roomId, userId: { in: [...playerIds] }, backgroundAssetId: sceneId },
    });
    return;
  }
  const now = Date.now();
  for (const [userId, here] of places) {
    // 目前所在的場景排在新開放的前面
    if (here) {
      await tx.roomSceneAccess.upsert({
        where: keyOf(roomId, userId, here),
        create: { roomId, userId, backgroundAssetId: here, isVisited: true, createdAt: new Date(now - 1) },
        update: {},
      });
    }
    if (here === sceneId) continue;
    await tx.roomSceneAccess.upsert({
      where: keyOf(roomId, userId, sceneId),
      create: { roomId, userId, backgroundAssetId: sceneId, createdAt: new Date(now) },
      update: {},
    });
  }
}

/** 玩家自己前往 GM 開放的場景；只移動自己 */
export async function goToScene(tx: Tx, roomId: string, userId: string, sceneId: string) {
  if (!(await canGo(tx, roomId, userId, sceneId))) {
    throw new ApiError(403, 'forbidden', 'GM 還沒有開放這個場景');
  }
  const scene = (await backgrounds(tx, roomId)).find((item) => item.id === sceneId);
  if (!scene) throw new ApiError(404, 'not-found', '找不到場景');
  await moveMember(tx, roomId, userId, { backgroundAssetId: sceneId, caption: scene.name.slice(0, 50) });
  await tx.roomSceneAccess.update({ where: keyOf(roomId, userId, sceneId), data: { isVisited: true } });
}
