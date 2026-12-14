type AssetCategory = 'background' | 'portrait' | 'prop';
export interface RoomAsset { id: string; name: string; category: AssetCategory; uploaderId: string | null }
/** 只有 GM 拿得到：每位玩家目前所在的場景 */
export interface RoomMemberScene { userId: string; backgroundAssetId: string | null; caption: string }
export interface RoomScene {
  backgroundAssetId: string | null;
  caption: string;
  shownPortraitIds: string[];
  shownPropId: string | null;
  memberScenes?: RoomMemberScene[];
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
  return path(code, `assets/${encodeURIComponent(id)}/file`);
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

/** playerIds：切換背景時要移到這個場景的玩家；沒帶就是全部玩家 */
export async function changeRoomScene(
  code: string, action: 'background' | 'show' | 'hide', assetId: string, playerIds?: string[],
) {
  await request(path(code, 'scene'), {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, assetId, playerIds }),
  });
}
