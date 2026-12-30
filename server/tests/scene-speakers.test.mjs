/* global fetch */
// 進房間時補上同場景最後發言的一位 NPC 和兩位玩家（#213，docs/spectra/changes/game-room-chat/specs/room-chat/spec.md）
// 執行：node --import tsx --test server/tests/scene-speakers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { errorHandler } from '../src/errors.ts';
import { messagesRouter } from '../src/game-interaction/routes/messages.ts';
import { roomSceneRouter } from '../src/game-interaction/routes/scene.ts';
import { moveMember } from '../src/game-interaction/scene-state.ts';
import { IDS, fakeSceneDb } from './fake-scene-db.mjs';

const castle = { backgroundAssetId: IDS.castle, caption: '山丘上的古堡' };

/** 每個測試用新的房間 id，記憶體裡的發言者才不會互相影響 */
async function withRoom(work) {
  const roomId = randomUUID();
  const db = fakeSceneDb();
  for (const table of [db.roomMember, db.roomScene, db.roomAsset]) for (const row of table.rows) row.roomId = roomId;
  const messages = [];
  db.message = {
    count: async () => 0,
    create: async ({ data }) => {
      const row = { ...data, id: randomUUID(), createdAt: new Date(), editedAt: null, deletedAt: null };
      messages.push(row);
      return row;
    },
    findFirst: async ({ where }) => messages.find((row) => row.id === where.id) ?? null,
    update: async ({ where, data }) => Object.assign(messages.find((row) => row.id === where.id), data),
  };
  db.script.findFirst = async () => ({ id: 'script', ownerId: IDS.gm, content: { scenes: [], npcs: [{ id: 'librarian', name: '圖書館員' }, { id: 'elder', name: '老人' }] } });
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const userId = req.headers['x-test-user'];
    res.locals.room = { roomId, userId, isGm: userId === IDS.gm,
      rules: { gmId: IDS.gm, allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true } };
    next();
  });
  app.use('/messages', messagesRouter(db));
  app.use('/scene', roomSceneRouter(db));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const request = (userId, path, method = 'GET', body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method, headers: { 'x-test-user': userId, 'content-type': 'application/json' }, body: body && JSON.stringify(body),
  });
  try {
    await work({
      db,
      move: (userId, scene) => moveMember(db, roomId, userId, scene),
      /** 玩家自己前往場景（走 API，和 move 不同） */
      async go(userId, assetId) {
        const access = await request(IDS.gm, '/scene/access', 'PATCH', { assetId, playerIds: [userId], isOpen: true });
        assert.equal(access.status, 204);
        assert.equal((await request(userId, '/scene/me', 'PATCH', { assetId })).status, 204);
      },
      sceneOf: async (userId) => (await request(userId, '/scene')).json(),
      async say(userId, extra = {}) {
        const response = await request(userId, '/messages', 'POST', { channel: 'main', body: '發言', ...extra });
        assert.equal(response.status, 201);
        return (await response.json()).id;
      },
      remove: (userId, id) => request(userId, `/messages/${id}`, 'DELETE'),
      async seenBy(userId) {
        const response = await request(userId, '/scene');
        assert.equal(response.status, 200);
        return (await response.json()).speakers.map((speaker) => speaker.speakerName ?? speaker.senderId);
      },
    });
  } finally { await new Promise((resolve) => server.close(resolve)); }
}

const npc = { speakerNpcId: 'librarian' };

test('晚進房間的人看得到同場景最後的 NPC 和玩家，由舊到新', () => withRoom(async ({ say, seenBy }) => {
  assert.deepEqual(await seenBy(IDS.potato), []);
  await say(IDS.cheli);
  await say(IDS.gm, npc);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.cheli, '圖書館員']);
  await say(IDS.strawberry);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.cheli, '圖書館員', IDS.strawberry]);
}));

test('NPC 只留最後一位，玩家留最後兩位，互相不會擠掉', () => withRoom(async ({ say, seenBy }) => {
  await say(IDS.cheli);
  await say(IDS.strawberry);
  await say(IDS.gm, npc);
  await say(IDS.gm, { speakerNpcId: 'elder' });
  assert.deepEqual(await seenBy(IDS.potato), [IDS.cheli, IDS.strawberry, '老人']);
  await say(IDS.potato);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.strawberry, '老人', IDS.potato]);
}));

test('同一人連續發言只算一位，並算成最新的', () => withRoom(async ({ say, seenBy }) => {
  await say(IDS.cheli);
  await say(IDS.strawberry);
  await say(IDS.cheli);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.strawberry, IDS.cheli]);
}));

test('只拿得到自己所在場景的發言者，不會知道別的場景有誰', () => withRoom(async ({ move, say, seenBy }) => {
  await say(IDS.strawberry);
  await move(IDS.cheli, castle);
  await say(IDS.cheli);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.strawberry]);
  assert.deepEqual(await seenBy(IDS.cheli), [IDS.cheli]);
  await move(IDS.gm, castle);
  await say(IDS.gm, npc);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.strawberry]);
  assert.deepEqual(await seenBy(IDS.cheli), [IDS.cheli, '圖書館員']);
}));

test('GM 用自己的身分、場外、線索發言都不算', () => withRoom(async ({ say, seenBy }) => {
  await say(IDS.cheli);
  await say(IDS.gm);
  await say(IDS.strawberry, { channel: 'ooc' });
  await say(IDS.gm, { channel: 'clue' });
  assert.deepEqual(await seenBy(IDS.potato), [IDS.cheli]);
}));

test('訊息刪除後，之後進房間的人看不到那則發言的立繪', () => withRoom(async ({ say, remove, seenBy }) => {
  await say(IDS.cheli);
  const id = await say(IDS.gm, npc);
  assert.equal((await remove(IDS.gm, id)).status, 200);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.cheli]);
}));

test('讀不到場景時訊息照常儲存', () => withRoom(async ({ db, say, seenBy }) => {
  const original = db.roomMemberScene.findUnique;
  db.roomMemberScene.findUnique = async () => { throw new Error('資料庫暫時無法使用'); };
  await say(IDS.cheli);
  db.roomMemberScene.findUnique = original;
  assert.deepEqual(await seenBy(IDS.potato), []);
}));

test('玩家去別的場景後，原本場景的人看不到他的立繪，NPC 和其他玩家照樣留著', () => withRoom(async ({ go, say, seenBy }) => {
  await say(IDS.cheli);
  await say(IDS.strawberry);
  await say(IDS.gm, npc);
  await go(IDS.cheli, IDS.castle);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.strawberry, '圖書館員']);
  assert.deepEqual(await seenBy(IDS.gm), [IDS.strawberry, '圖書館員']);
}));

test('玩家回到原本的場景，再發言才會出現立繪', () => withRoom(async ({ go, say, seenBy }) => {
  await say(IDS.cheli);
  await go(IDS.cheli, IDS.castle);
  await go(IDS.cheli, IDS.library);
  assert.deepEqual(await seenBy(IDS.potato), []);
  await say(IDS.cheli);
  assert.deepEqual(await seenBy(IDS.potato), [IDS.cheli]);
}));

test('只告訴玩家誰不在這裡，不說他在哪個場景', () => withRoom(async ({ go, sceneOf }) => {
  assert.deepEqual((await sceneOf(IDS.potato)).awayPlayerIds, []);
  await go(IDS.cheli, IDS.castle);
  const scene = await sceneOf(IDS.potato);
  assert.deepEqual(scene.awayPlayerIds, [IDS.cheli]);
  assert.doesNotMatch(JSON.stringify(scene), new RegExp(`${IDS.castle}|${castle.caption}`));
}));
