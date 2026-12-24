/* global fetch, process, setTimeout */
// GM 開放場景，玩家自己決定去不去（docs/spectra/changes/game-room-gm-tools/specs/scene-assets/spec.md）
// 執行：node --import tsx --test server/tests/scene-share.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { changeAccess, goToScene, memberScenes, openScenesOf } from '../src/game-interaction/scene-access.ts';
import { changeOverlay, forgetAsset, moveMember, sceneFor } from '../src/game-interaction/scene-state.ts';
import { requireMember } from '../src/game-interaction/http.ts';
import { roomAssetsRouter, roomSceneRouter } from '../src/game-interaction/routes/scene.ts';
import { errorHandler } from '../src/errors.ts';
import { IDS, fakeSceneDb } from './fake-scene-db.mjs';

const castle = { backgroundAssetId: IDS.castle, caption: '山丘上的古堡' };
const library = { backgroundAssetId: IDS.library, caption: '夜晚的圖書館' };
const players = [IDS.cheli, IDS.strawberry, IDS.bulu, IDS.potato];

const open = (db, sceneId, ...ids) => changeAccess(db, IDS.room, IDS.gm, sceneId, ids, true);
const close = (db, sceneId, ...ids) => changeAccess(db, IDS.room, IDS.gm, sceneId, ids, false);
const go = (db, userId, sceneId) => goToScene(db, IDS.room, userId, sceneId);
const captionOf = async (db, userId) => (await sceneFor(db, IDS.room, userId)).caption;
const namesOf = async (db, userId) => (await openScenesOf(db, IDS.room, userId)).map((scene) => scene.name);
const status = (code) => (error) => error.status === code;

test('GM looks at another scene：只換 GM 自己的場景，玩家不動', async () => {
  const db = fakeSceneDb();
  await moveMember(db, IDS.room, IDS.gm, castle);
  assert.equal(await captionOf(db, IDS.gm), '山丘上的古堡');
  for (const id of players) assert.equal(await captionOf(db, id), '夜晚的圖書館');
});

test('舊房間沒有資料：玩家在開場場景，清單只有這一個', async () => {
  const db = fakeSceneDb();
  assert.deepEqual(await openScenesOf(db, IDS.room, IDS.cheli), [{ id: IDS.library, name: '夜晚的圖書館', isNew: false }]);
});

test('Open a scene to some players：只有勾選的玩家看得到，而且沒有人被移動', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli, IDS.strawberry);
  for (const id of [IDS.cheli, IDS.strawberry]) {
    assert.deepEqual(await openScenesOf(db, IDS.room, id), [
      { id: IDS.library, name: '夜晚的圖書館', isNew: false },
      { id: IDS.castle, name: '山丘上的古堡', isNew: true },
    ]);
  }
  for (const id of [IDS.bulu, IDS.potato]) assert.deepEqual(await namesOf(db, id), ['夜晚的圖書館']);
  for (const id of players) assert.equal(await captionOf(db, id), '夜晚的圖書館');
});

test('重複開放不會重複出現，也不會重新標成「新」', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli);
  await go(db, IDS.cheli, IDS.castle);
  await go(db, IDS.cheli, IDS.library);
  await open(db, IDS.castle, IDS.cheli);
  assert.deepEqual((await openScenesOf(db, IDS.room, IDS.cheli)).map((scene) => scene.isNew), [false, false]);
});

test('新開放的場景排在舊的後面；取消後重新開放排到最後', async () => {
  const db = fakeSceneDb();
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
  await open(db, IDS.study, IDS.cheli);
  await tick();
  await open(db, IDS.castle, IDS.cheli);
  assert.deepEqual(await namesOf(db, IDS.cheli), ['夜晚的圖書館', '舊書房', '山丘上的古堡']);
  await tick();
  await close(db, IDS.study, IDS.cheli);
  await open(db, IDS.study, IDS.cheli);
  assert.deepEqual(await namesOf(db, IDS.cheli), ['夜晚的圖書館', '山丘上的古堡', '舊書房']);
});

test('Close a scene：取消後從清單消失，也不能再去', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli, IDS.strawberry);
  await close(db, IDS.castle, IDS.cheli);
  assert.deepEqual(await namesOf(db, IDS.cheli), ['夜晚的圖書館']);
  assert.deepEqual(await namesOf(db, IDS.strawberry), ['夜晚的圖書館', '山丘上的古堡'], '不影響別人');
  await assert.rejects(go(db, IDS.cheli, IDS.castle), status(403));
});

test('Player already in the scene：玩家正在那個場景時不能取消開放', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli, IDS.bulu);
  await go(db, IDS.cheli, IDS.castle);
  await assert.rejects(close(db, IDS.castle, IDS.cheli, IDS.bulu), status(409));
  assert.deepEqual(await namesOf(db, IDS.bulu), ['夜晚的圖書館', '山丘上的古堡'], '整批都不改');
  await assert.rejects(close(db, IDS.library, IDS.potato), status(409), '開場場景也一樣');
});

test('Go to an opened scene：只移動自己，去過就不再標「新」，也回得去原本的場景', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli, IDS.strawberry);
  await go(db, IDS.cheli, IDS.castle);
  assert.equal(await captionOf(db, IDS.cheli), '山丘上的古堡');
  assert.equal(await captionOf(db, IDS.strawberry), '夜晚的圖書館');
  assert.ok((await openScenesOf(db, IDS.room, IDS.cheli)).every((scene) => !scene.isNew));
  assert.deepEqual(await namesOf(db, IDS.cheli), ['夜晚的圖書館', '山丘上的古堡'], '順序不變');
  await go(db, IDS.cheli, IDS.library);
  assert.equal(await captionOf(db, IDS.cheli), '夜晚的圖書館');
});

test('Scene that is not open：沒開放的場景去不了', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli);
  await assert.rejects(go(db, IDS.potato, IDS.castle), status(403));
  assert.equal(await captionOf(db, IDS.potato), '夜晚的圖書館');
});

test('Reconnect after moving：重新讀取還是同一個場景', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.strawberry);
  await go(db, IDS.strawberry, IDS.castle);
  const first = await sceneFor(db, IDS.room, IDS.strawberry);
  assert.deepEqual(await sceneFor(db, IDS.room, IDS.strawberry), first);
  assert.equal(first.backgroundAssetId, IDS.castle);
});

test('GM 拿得到每位玩家在哪、可以去哪，不含 GM 自己', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli);
  await go(db, IDS.cheli, IDS.castle);
  const rows = await memberScenes(db, IDS.room, IDS.gm);
  assert.deepEqual(rows.map((row) => row.userId), players);
  assert.deepEqual(rows[0], { userId: IDS.cheli, ...castle, openSceneIds: [IDS.library, IDS.castle] });
  assert.deepEqual(rows[3], { userId: IDS.potato, ...library, openSceneIds: [IDS.library] });
});

test('Portrait stays with its scene：只有同一個場景的玩家看得到立繪', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli);
  await go(db, IDS.cheli, IDS.castle);
  await changeOverlay(db, IDS.room, IDS.gm, { id: IDS.librarian, category: 'portrait' }, 'show');
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.potato)).shownPortraitIds, [IDS.librarian]);
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.cheli)).shownPortraitIds, []);
});

test('Fourth portrait replaces the oldest：每個場景最多 3 張立繪', async () => {
  const db = fakeSceneDb();
  for (const id of [IDS.librarian, IDS.oldMan, IDS.cat, IDS.owl]) {
    await changeOverlay(db, IDS.room, IDS.gm, { id, category: 'portrait' }, 'show');
  }
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.bulu)).shownPortraitIds, [IDS.oldMan, IDS.cat, IDS.owl]);
});

test('舊資料的立繪留在原本的場景，不會跟著 GM 換場景', async () => {
  const db = fakeSceneDb();
  db.roomScene.rows[0].shownPortraitIds = [IDS.librarian]; // 這個功能之前就展示中的立繪
  await moveMember(db, IDS.room, IDS.gm, castle);
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.gm)).shownPortraitIds, []);
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.bulu)).shownPortraitIds, [IDS.librarian]);
});

test('刪除素材時，指到它的場景、立繪和開放紀錄一起清掉', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli, IDS.bulu);
  await go(db, IDS.cheli, IDS.castle);
  await moveMember(db, IDS.room, IDS.gm, castle);
  await changeOverlay(db, IDS.room, IDS.gm, { id: IDS.librarian, category: 'portrait' }, 'show');
  await forgetAsset(db, IDS.room, IDS.castle);
  assert.equal(await captionOf(db, IDS.cheli), '夜晚的圖書館', '回到房間場景');
  assert.equal(db.roomSceneOverlay.rows.length, 0);
  for (const id of [IDS.cheli, IDS.bulu]) assert.deepEqual(await namesOf(db, id), ['夜晚的圖書館']);
});

// ===== 透過 HTTP 測權限 =====

async function withServer(db, run) {
  process.env.NODE_ENV = 'test';
  process.env.ROOM_DEV_AUTH = 'true';
  const app = express();
  app.use(express.json());
  app.use('/api/v1/rooms/:roomCode/scene', requireMember(db), roomSceneRouter(db));
  app.use('/api/v1/rooms/:roomCode/assets', requireMember(db), roomAssetsRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/rooms/A7F3K9`;
  const get = (userId, path = '/scene') => fetch(base + path, { headers: { 'x-dev-user-id': userId } });
  const patch = async (userId, path, body) => (await fetch(base + path, {
    method: 'PATCH', headers: { 'x-dev-user-id': userId, 'content-type': 'application/json' }, body: JSON.stringify(body),
  })).status;
  try { await run({ get, patch }); } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    delete process.env.ROOM_DEV_AUTH;
    delete process.env.NODE_ENV;
  }
}

test('Hidden scene is not sent：回應裡完全沒有別人的場景', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli);
  await withServer(db, async ({ get }) => {
    const response = await get(IDS.potato);
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.equal(JSON.parse(text).caption, '夜晚的圖書館');
    assert.ok(!text.includes(IDS.castle) && !text.includes('山丘上的古堡'), '不能出現古堡');
    assert.ok(!text.includes('memberScenes'), '玩家拿不到每位玩家在哪');

    const gm = await (await get(IDS.gm)).json();
    assert.equal(gm.memberScenes.length, 4);
    assert.equal(gm.openScenes, undefined);
  });
});

test('圖片權限：沒開放的場景圖片讀不到，開放後才讀得到，取消後又讀不到', async () => {
  const db = fakeSceneDb();
  const message = async (get) => (await (await get(IDS.cheli, `/assets/${IDS.castle}/file`)).json()).error.message;
  // 測試沒有真的圖檔：用有沒有走到「讀檔」來分辨
  let reads = 0;
  const original = db.roomSceneAccess.findUnique;
  db.roomSceneAccess.findUnique = async (args) => { const row = await original(args); if (row) reads += 1; return row; };
  await withServer(db, async ({ get }) => {
    await message(get);
    assert.equal(reads, 0, '沒開放時擋下');
    await open(db, IDS.castle, IDS.cheli);
    await message(get);
    assert.equal(reads, 1, '開放後通過權限檢查');
    await close(db, IDS.castle, IDS.cheli);
    await message(get);
    assert.equal(reads, 1, '取消後又擋下');
  });
});

test('開放場景：只有 GM 可以，而且只能選這個房間的玩家、至少一位', async () => {
  const db = fakeSceneDb();
  await withServer(db, async ({ get, patch }) => {
    const body = { assetId: IDS.castle, playerIds: [IDS.cheli], isOpen: true };
    const access = (userId, changes = {}) => patch(userId, '/scene/access', { ...body, ...changes });
    assert.equal(await access(IDS.cheli), 403);
    assert.equal(await access(IDS.outsider), 403);
    assert.equal(await access(IDS.gm, { playerIds: [] }), 400);
    assert.equal(await access(IDS.gm, { playerIds: [IDS.outsider] }), 400);
    assert.equal(await access(IDS.gm, { playerIds: [IDS.gm] }), 400, 'GM 不算玩家');
    assert.equal(await access(IDS.gm, { playerIds: [IDS.cheli, IDS.cheli] }), 400);
    assert.equal(await access(IDS.gm, { isOpen: 'yes' }), 400);
    assert.equal(await access(IDS.gm, { assetId: IDS.librarian }), 404, '立繪不是場景');
    assert.equal(db.roomSceneAccess.rows.length, 0, '被拒絕時沒有寫入');
    assert.equal(await access(IDS.gm), 204);
    const scene = await (await get(IDS.cheli)).json();
    assert.equal(scene.caption, '夜晚的圖書館');
    assert.deepEqual(scene.openScenes.map((item) => item.name), ['夜晚的圖書館', '山丘上的古堡']);
  });
});

test('前往與查看：玩家只能移動自己，GM 查看場景不影響玩家', async () => {
  const db = fakeSceneDb();
  await open(db, IDS.castle, IDS.cheli);
  await withServer(db, async ({ get, patch }) => {
    const caption = async (userId) => (await (await get(userId)).json()).caption;
    assert.equal(await patch(IDS.potato, '/scene/me', { assetId: IDS.castle }), 403);
    assert.equal(await patch(IDS.gm, '/scene/me', { assetId: IDS.castle }), 403);
    assert.equal(await patch(IDS.cheli, '/scene/me', { assetId: 'castle' }), 400);
    assert.equal(await patch(IDS.cheli, '/scene', { action: 'background', assetId: IDS.castle }), 403);
    assert.equal(await patch(IDS.cheli, '/scene/me', { assetId: IDS.castle }), 204);
    assert.equal(await caption(IDS.cheli), '山丘上的古堡');
    assert.equal(await patch(IDS.gm, '/scene', { action: 'background', assetId: IDS.study }), 204);
    assert.equal(await caption(IDS.gm), '舊書房');
    assert.equal(await caption(IDS.cheli), '山丘上的古堡');
    assert.equal(await caption(IDS.potato), '夜晚的圖書館');
  });
});
