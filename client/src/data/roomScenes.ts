import type { RoomApiMessage } from './roomMessages';
import { previewImageUrl } from '../features/team-preview/previewMode';

type AssetCategory = 'background' | 'portrait' | 'prop';
export interface RoomAsset { id: string; name: string; category: AssetCategory; uploaderId: string | null }
/** 只有 GM 拿得到：每位玩家目前所在的場景 */
export interface RoomMemberScene { userId: string; backgroundAssetId: string | null; caption: string; openSceneIds: string[] }
/** 玩家可以去的場景 */
export interface OpenScene { id: string; name: string; isNew: boolean }
export interface RoomScene {
  backgroundAssetId: string | null;
  caption: string;
  shownPortraitIds: string[];
  shownPropId: string | null;
  memberScenes?: RoomMemberScene[];
  /** 只有玩家拿得到：GM 開放給自己的場景，照開放的先後排 */
  openScenes?: OpenScene[];
  /** 這個場景最後發言的一位 NPC 和兩位玩家，由舊到新；進房間時用來補上立繪 */
  speakers: Pick<RoomApiMessage, 'id' | 'senderId' | 'speakerNpcId' | 'speakerName'>[];
  /** 不在這個場景的玩家：拿掉他們留下的立繪。只說不在這裡，不說在哪裡 */
  awayPlayerIds?: string[];
}

function path(code: string, resource: string) {
  return `/api/v1/rooms/${encodeURIComponent(code)}/${resource}`;
}

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? '房間素材操作失敗。');
  }
  return response;
}

export async function loadRoomScene(code: string, signal?: AbortSignal): Promise<RoomScene> {
  return (await request(path(code, 'scene'), { signal })).json();
}

export async function listRoomAssets(code: string, signal?: AbortSignal): Promise<RoomAsset[]> {
  return (await request(path(code, 'assets'), { signal })).json();
}

export function roomAssetUrl(code: string, id: string) {
  return previewImageUrl(path(code, `assets/${encodeURIComponent(id)}/file`));
}

export async function addRoomAsset(code: string, category: AssetCategory, file: File) {
  const body = new FormData();
  body.append('category', category);
  body.append('file', file);
  await request(path(code, 'assets'), { method: 'POST', body });
}

export async function removeRoomAsset(code: string, id: string) {
  await request(path(code, `assets/${encodeURIComponent(id)}`), { method: 'DELETE' });
}

export async function changeRoomScene(code: string, action: 'background' | 'show' | 'hide', assetId: string) {
  await request(path(code, 'scene'), {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, assetId }),
  });
}

/** GM 開放或取消開放場景給玩家；玩家不會被移動 */
export async function changeSceneAccess(code: string, assetId: string, playerIds: string[], isOpen: boolean) {
  await request(path(code, 'scene/access'), {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ assetId, playerIds, isOpen }),
  });
}

/** 玩家自己前往 GM 開放的場景 */
export async function goToScene(code: string, assetId: string) {
  await request(path(code, 'scene/me'), {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ assetId }),
  });
}
