/* global fetch, process */
// 場景開放給部分玩家（docs/spectra/changes/game-room-gm-tools/specs/scene-assets/spec.md）
// 執行：node --import tsx --test server/tests/scene-share.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { changeOverlay, forgetAsset, memberScenes, moveToScene, sceneFor } from '../src/game-interaction/scene-state.ts';
import { requireMember } from '../src/game-interaction/http.ts';
import { roomSceneRouter } from '../src/game-interaction/routes/scene.ts';
import { errorHandler } from '../src/errors.ts';
import { IDS, fakeSceneDb } from './fake-scene-db.mjs';

const castle = { backgroundAssetId: IDS.castle, caption: '山丘上的古堡' };
const library = { backgroundAssetId: IDS.library, caption: '夜晚的圖書館' };

test('Split the party：只移動勾選的玩家，其他玩家留在原本的場景', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.cheli, IDS.strawberry]);
  assert.equal((await sceneFor(db, IDS.room, IDS.cheli)).caption, '山丘上的古堡');
  assert.equal((await sceneFor(db, IDS.room, IDS.strawberry)).caption, '山丘上的古堡');
  assert.equal((await sceneFor(db, IDS.room, IDS.bulu)).caption, '夜晚的圖書館');
  assert.equal((await sceneFor(db, IDS.room, IDS.potato)).caption, '夜晚的圖書館');
  assert.equal((await sceneFor(db, IDS.room, IDS.gm)).caption, '山丘上的古堡', 'GM 看到自己最後切換的場景');
});

test('Reconnect after a split：重新讀取還是同一個場景', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.strawberry]);
  const first = await sceneFor(db, IDS.room, IDS.strawberry);
  const again = await sceneFor(db, IDS.room, IDS.strawberry);
  assert.deepEqual(again, first);
  assert.equal(again.backgroundAssetId, IDS.castle);
});

test('GM 拿得到每位玩家所在的場景，不含 GM 自己', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.cheli]);
  const scenes = Object.fromEntries((await memberScenes(db, IDS.room, IDS.gm)).map((item) => [item.userId, item.caption]));
  assert.deepEqual(scenes, {
    [IDS.cheli]: '山丘上的古堡', [IDS.strawberry]: '夜晚的圖書館', [IDS.bulu]: '夜晚的圖書館', [IDS.potato]: '夜晚的圖書館',
  });
});

test('沒有勾選玩家（全部玩家）：大家回到同一個場景，清掉個別的場景', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.cheli]);
  await moveToScene(db, IDS.room, IDS.gm, library);
  assert.equal(db.roomMemberScene.rows.length, 0);
  for (const id of [IDS.gm, IDS.cheli, IDS.potato]) assert.equal((await sceneFor(db, IDS.room, id)).caption, '夜晚的圖書館');
});

test('Portrait stays with its scene：只有同一個場景的玩家看得到立繪', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.cheli]);
  await moveToScene(db, IDS.room, IDS.gm, library, [IDS.strawberry]); // GM 回到圖書館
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

test('舊資料的立繪不會跟著換到新場景', async () => {
  const db = fakeSceneDb();
  db.roomScene.rows[0].shownPortraitIds = [IDS.librarian]; // 這個功能之前就展示中的立繪
  await moveToScene(db, IDS.room, IDS.gm, castle);
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.bulu)).shownPortraitIds, []);
  await moveToScene(db, IDS.room, IDS.gm, library);
  assert.deepEqual((await sceneFor(db, IDS.room, IDS.bulu)).shownPortraitIds, [IDS.librarian], '回到圖書館時立繪還在');
});

test('刪除素材時，指到它的場景和立繪一起清掉', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.cheli]);
  await changeOverlay(db, IDS.room, IDS.gm, { id: IDS.librarian, category: 'portrait' }, 'show');
  await forgetAsset(db, IDS.room, IDS.castle);
  assert.equal((await sceneFor(db, IDS.room, IDS.cheli)).caption, '夜晚的圖書館', '回到房間場景');
  assert.equal(db.roomSceneOverlay.rows.length, 0);
});

// ===== 透過 HTTP 測權限 =====

async function withServer(db, run) {
  process.env.NODE_ENV = 'test';
  process.env.ROOM_DEV_AUTH = 'true';
  const app = express();
  app.use(express.json());
  app.use('/api/v1/rooms/:roomCode/scene', requireMember(db), roomSceneRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/v1/rooms/A7F3K9/scene`;
  const call = (userId, init = {}) => fetch(url, {
    ...init,
    headers: { 'x-dev-user-id': userId, 'content-type': 'application/json', ...init.headers },
    body: init.body && JSON.stringify(init.body),
  });
  try { await run(call); } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    delete process.env.ROOM_DEV_AUTH;
    delete process.env.NODE_ENV;
  }
}

test('Hidden scene is not sent：玩家只拿到自己的場景，回應裡完全沒有別的場景', async () => {
  const db = fakeSceneDb();
  await moveToScene(db, IDS.room, IDS.gm, castle, [IDS.cheli]);
  await withServer(db, async (call) => {
    const response = await call(IDS.potato);
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.equal(JSON.parse(text).caption, '夜晚的圖書館');
    assert.ok(!text.includes(IDS.castle) && !text.includes('山丘上的古堡'), '不能出現古堡');
    assert.ok(!text.includes('memberScenes'), '玩家拿不到每位玩家在哪');

    const gm = await (await call(IDS.gm)).json();
    assert.equal(gm.memberScenes.length, 4);
  });
});

test('切換場景：玩家送請求被拒，GM 只能選這個房間的玩家，且至少一位', async () => {
  const db = fakeSceneDb();
  await withServer(db, async (call) => {
    const patch = (userId, body) => call(userId, { method: 'PATCH', body });
    const base = { action: 'background', assetId: IDS.castle };
    assert.equal((await patch(IDS.cheli, { ...base, playerIds: [IDS.cheli] })).status, 403);
    assert.equal((await patch(IDS.gm, { ...base, playerIds: [] })).status, 400);
    assert.equal((await patch(IDS.gm, { ...base, playerIds: [IDS.outsider] })).status, 400);
    assert.equal((await patch(IDS.gm, { ...base, playerIds: [IDS.gm] })).status, 400, 'GM 不算玩家');
    assert.equal((await patch(IDS.gm, { ...base, playerIds: [IDS.cheli, IDS.cheli] })).status, 400);
    assert.equal((await patch(IDS.gm, { action: 'show', assetId: IDS.librarian, playerIds: [IDS.cheli] })).status, 400);
    assert.equal((await patch(IDS.gm, { ...base, playerIds: [IDS.cheli] })).status, 204);
    assert.equal((await (await call(IDS.cheli)).json()).caption, '山丘上的古堡');
    assert.equal((await (await call(IDS.bulu)).json()).caption, '夜晚的圖書館');
  });
});
